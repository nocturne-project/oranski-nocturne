/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { PlaylistsRepository, PlaylistItemsRepository, NotesRepository, UsersRepository, MiMeta, MiNote, MiUser } from '@/models/_.js';
import type { MiPlaylist, PlaylistVisibility } from '@/models/Playlist.js';
import type { MiPlaylistItem } from '@/models/PlaylistItem.js';
import { bindThis } from '@/decorators.js';
import { IdService } from '@/core/IdService.js';
import { CacheService } from '@/core/CacheService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import { shouldHideNoteByTime } from '@/misc/should-hide-note-by-time.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';

export const MAX_PLAYLISTS = 50;
export const MAX_PLAYLIST_ITEMS = 200;

export const playlistErrorIds = {
	noSuchPlaylist: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a01',
	noSuchItem: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a02',
	cannotAdd: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a03',
	alreadyAdded: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a04',
	tooManyPlaylists: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a05',
	tooManyItems: 'b4a3a1c0-0d0e-4f39-9d55-1a0f6f3c2a06',
} as const;

function fail(key: keyof typeof playlistErrorIds): never {
	throw new IdentifiableError(playlistErrorIds[key], key);
}

@Injectable()
export class PlaylistService {
	constructor(
		@Inject(DI.meta)
		private meta: MiMeta,
		@Inject(DI.playlistsRepository)
		private playlistsRepository: PlaylistsRepository,
		@Inject(DI.playlistItemsRepository)
		private playlistItemsRepository: PlaylistItemsRepository,
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,
		private idService: IdService,
		private cacheService: CacheService,
		private noteEntityService: NoteEntityService,
		private userEntityService: UserEntityService,
		private driveFileEntityService: DriveFileEntityService,
	) {
	}

	@bindThis
	private async isBlockedBetween(a: MiUser['id'], b: MiUser['id']): Promise<boolean> {
		const [blockedBy, blocking] = await Promise.all([
			this.cacheService.userBlockedCache.fetch(a),
			this.cacheService.userBlockingCache.fetch(a),
		]);
		return blockedBy.has(b) || blocking.has(b);
	}

	/** 閲覧者がこのプレイリストを開けるか。持ち主以外は公開範囲・ブロック・持ち主の状態で決まる */
	@bindThis
	private async canView(playlist: MiPlaylist, owner: MiUser, meId: MiUser['id'] | null): Promise<boolean> {
		if (meId === playlist.userId) return true;
		if (owner.isSuspended || owner.isDeleted) return false;
		if (playlist.visibility === 'private') return false;
		if (meId == null) {
			return playlist.visibility === 'public'
				&& this.meta.ugcVisibilityForVisitor !== 'none'
				&& !owner.requireSigninToViewContents;
		}
		if (await this.isBlockedBetween(meId, owner.id)) return false;
		if (playlist.visibility === 'public') return true;
		const myFollowings = await this.cacheService.userFollowingsCache.fetch(meId);
		if (!Object.hasOwn(myFollowings, owner.id)) return false;
		if (playlist.visibility === 'followers') return true;
		const ownerFollowings = await this.cacheService.userFollowingsCache.fetch(owner.id);
		return Object.hasOwn(ownerFollowings, meId);
	}

	/**
	 * 投稿の添付を今この閲覧者に見せてよいか。表示・再生のたびに確かめる。
	 * 対象はパブリックかホームの投稿だけ(持ち主本人にも同じ条件)。
	 */
	@bindThis
	private async isNoteAvailable(note: MiNote, fileId: string, meId: MiUser['id'] | null): Promise<boolean> {
		if (note.visibility !== 'public' && note.visibility !== 'home') return false;
		if (!note.fileIds.includes(fileId)) return false;
		const author = note.user ?? await this.usersRepository.findOneByOrFail({ id: note.userId });
		if (author.isSuspended || author.isDeleted) return false;
		if (meId === author.id) return true;
		if (meId == null) {
			if (this.meta.ugcVisibilityForVisitor === 'none') return false;
			if (this.meta.ugcVisibilityForVisitor === 'local' && note.userHost != null) return false;
			if (author.requireSigninToViewContents) return false;
		} else if (await this.isBlockedBetween(meId, author.id)) {
			return false;
		}
		const createdAt = this.idService.parse(note.id).date.toISOString();
		if (shouldHideNoteByTime(author.makeNotesHiddenBefore, createdAt)) return false;
		// 古い投稿をフォロワー限定にする設定の対象は、公開・ホームではなくなったものとして扱う
		if (shouldHideNoteByTime(author.makeNotesFollowersOnlyBefore, createdAt)) return false;
		return true;
	}

	@bindThis
	private async getOwned(playlistId: string, me: MiUser): Promise<MiPlaylist> {
		return await this.playlistsRepository.findOneBy({ id: playlistId, userId: me.id }) ?? fail('noSuchPlaylist');
	}

	@bindThis
	private async getViewable(playlistId: string, meId: MiUser['id'] | null): Promise<{ playlist: MiPlaylist; owner: MiUser }> {
		const playlist = await this.playlistsRepository.findOneBy({ id: playlistId }) ?? fail('noSuchPlaylist');
		const owner = await this.usersRepository.findOneByOrFail({ id: playlist.userId });
		// 見られないときは、存在しないときと同じ返事にする
		if (!await this.canView(playlist, owner, meId)) fail('noSuchPlaylist');
		return { playlist, owner };
	}

	@bindThis
	private async packItem(item: MiPlaylistItem, me: MiUser | null) {
		const note = item.note;
		const file = item.file;
		if (note == null || file == null || !await this.isNoteAvailable(note, item.fileId, me?.id ?? null)) {
			return { id: item.id, available: false };
		}
		return {
			id: item.id,
			available: true,
			noteId: note.id,
			cw: note.cw,
			file: await this.driveFileEntityService.pack(file, { self: false }),
			user: await this.userEntityService.pack(note.user ?? note.userId, me),
		};
	}

	@bindThis
	private async packSummary(playlist: MiPlaylist) {
		return {
			id: playlist.id,
			name: playlist.name,
			visibility: playlist.visibility,
			itemCount: await this.playlistItemsRepository.countBy({ playlistId: playlist.id }),
		};
	}

	@bindThis
	public async list(me: MiUser) {
		const playlists = await this.playlistsRepository.find({ where: { userId: me.id }, order: { id: 'DESC' } });
		return await Promise.all(playlists.map(async p => ({ ...await this.packSummary(p), ...await this.overview(p.id, me.id) })));
	}

	/**
	 * 一覧に出すアイコンの種類とカバー。どちらも、いま見られる曲だけで決める。
	 * 種類は多い方(動画が半分より多ければ動画、空は null)。カバーは CW の無い動画のサムネイルを 4 枚まで
	 */
	@bindThis
	private async overview(playlistId: string, meId: MiUser['id']) {
		const items = await this.playlistItemsRepository.find({
			where: { playlistId },
			relations: { file: true, note: { user: true } },
			order: { position: 'ASC', id: 'ASC' },
		});
		const covers = new Map<string, { id: string; thumbnailUrl: string; isSensitive: boolean }>();
		let total = 0;
		let videos = 0;
		for (const item of items) {
			if (item.note == null || item.file == null || !await this.isNoteAvailable(item.note, item.fileId, meId)) continue;
			total++;
			if (!item.file.type.startsWith('video/')) continue;
			videos++;
			const thumbnailUrl = item.note.cw == null ? this.driveFileEntityService.getThumbnailUrl(item.file) : null;
			if (thumbnailUrl != null) covers.set(item.fileId, { id: item.fileId, thumbnailUrl, isSensitive: item.file.isSensitive });
		}
		return {
			kind: total === 0 ? null : videos > total - videos ? 'video' as const : 'audio' as const,
			// 閲覧注意は後ろに回す(隠して見せるので、ほかのサムネイルがあればそちらを使う)
			covers: [...covers.values()].sort((a, b) => Number(a.isSensitive) - Number(b.isSensitive)).slice(0, 4),
		};
	}

	@bindThis
	public async show(playlistId: string, me: MiUser | null) {
		const { playlist, owner } = await this.getViewable(playlistId, me?.id ?? null);
		const items = await this.playlistItemsRepository.find({
			where: { playlistId: playlist.id },
			relations: { note: { user: true }, file: true },
			order: { position: 'ASC', id: 'ASC' },
		});
		return {
			...await this.packSummary(playlist),
			isOwner: me?.id === playlist.userId,
			user: await this.userEntityService.pack(owner, me),
			items: await Promise.all(items.map(item => this.packItem(item, me))),
		};
	}

	@bindThis
	public async check(playlistId: string, itemId: string, me: MiUser | null): Promise<{ available: boolean }> {
		await this.getViewable(playlistId, me?.id ?? null);
		const item = await this.playlistItemsRepository.findOne({
			where: { id: itemId, playlistId },
			relations: { note: { user: true } },
		}) ?? fail('noSuchItem');
		return { available: item.note != null && await this.isNoteAvailable(item.note, item.fileId, me?.id ?? null) };
	}

	@bindThis
	public async create(me: MiUser, name: string, visibility: PlaylistVisibility) {
		if (await this.playlistsRepository.countBy({ userId: me.id }) >= MAX_PLAYLISTS) fail('tooManyPlaylists');
		const playlist = await this.playlistsRepository.insertOne({ id: this.idService.gen(), userId: me.id, name, visibility });
		return await this.packSummary(playlist);
	}

	@bindThis
	public async update(me: MiUser, playlistId: string, patch: { name?: string; visibility?: PlaylistVisibility }) {
		const playlist = await this.getOwned(playlistId, me);
		const name = patch.name ?? playlist.name;
		const visibility = patch.visibility ?? playlist.visibility;
		await this.playlistsRepository.update(playlist.id, { name, visibility });
		return await this.packSummary({ ...playlist, name, visibility });
	}

	@bindThis
	public async delete(me: MiUser, playlistId: string): Promise<void> {
		const playlist = await this.getOwned(playlistId, me);
		await this.playlistsRepository.delete(playlist.id);
	}

	@bindThis
	public async addItem(me: MiUser, playlistId: string, noteId: string, fileId: string): Promise<void> {
		const playlist = await this.getOwned(playlistId, me);
		const note = await this.notesRepository.findOne({ where: { id: noteId }, relations: { user: true } });
		if (note == null || !await this.noteEntityService.isVisibleForMe(note, me.id)) fail('cannotAdd');
		if (!await this.isNoteAvailable(note, fileId, me.id)) fail('cannotAdd');
		const type = note.attachedFileTypes[note.fileIds.indexOf(fileId)] ?? '';
		if (!type.startsWith('audio/') && !type.startsWith('video/')) fail('cannotAdd');
		if (await this.playlistItemsRepository.existsBy({ playlistId: playlist.id, noteId, fileId })) fail('alreadyAdded');
		if (await this.playlistItemsRepository.countBy({ playlistId: playlist.id }) >= MAX_PLAYLIST_ITEMS) fail('tooManyItems');
		const last = await this.playlistItemsRepository.findOne({ where: { playlistId: playlist.id }, order: { position: 'DESC' } });
		await this.playlistItemsRepository.insert({ id: this.idService.gen(), playlistId: playlist.id, noteId, fileId, position: (last?.position ?? 0) + 1 });
	}

	@bindThis
	public async removeItem(me: MiUser, playlistId: string, itemId: string): Promise<void> {
		const playlist = await this.getOwned(playlistId, me);
		const result = await this.playlistItemsRepository.delete({ id: itemId, playlistId: playlist.id });
		if (!result.affected) fail('noSuchItem');
	}

	/** 渡した順に並べ替える。このプレイリストの項目すべてを過不足なく渡す */
	@bindThis
	public async reorder(me: MiUser, playlistId: string, itemIds: string[]): Promise<void> {
		const playlist = await this.getOwned(playlistId, me);
		const found = await this.playlistItemsRepository.countBy({ playlistId: playlist.id, id: In(itemIds) });
		const total = await this.playlistItemsRepository.countBy({ playlistId: playlist.id });
		if (found !== itemIds.length || total !== itemIds.length) fail('noSuchItem');
		await this.playlistItemsRepository.manager.transaction(async manager => {
			for (const [i, itemId] of itemIds.entries()) {
				await manager.update(this.playlistItemsRepository.target, { id: itemId, playlistId: playlist.id }, { position: i + 1 });
			}
		});
	}
}
