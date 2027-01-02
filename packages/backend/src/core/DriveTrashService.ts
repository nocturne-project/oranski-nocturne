/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { Inject, Injectable } from '@nestjs/common';
import { In, LessThan, MoreThan } from 'typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { Config } from '@/config.js';
import type { DriveTrashFilesRepository, MiUser } from '@/models/_.js';
import { MiDriveFile } from '@/models/DriveFile.js';
import { MiDriveFolder } from '@/models/DriveFolder.js';
import { MiDriveTrashFile, type DriveTrashRefs } from '@/models/DriveTrashFile.js';
import { MiUser as MiUserEntity } from '@/models/User.js';
import { MiChannel } from '@/models/Channel.js';
import { MiChatRoom } from '@/models/ChatRoom.js';
import { MiChatProfile } from '@/models/ChatProfile.js';
import { MiChatMessage } from '@/models/ChatMessage.js';
import { MiPage } from '@/models/Page.js';
import { MiPlaylistItem } from '@/models/PlaylistItem.js';
import { MiPlaylist } from '@/models/Playlist.js';
import { MiNote } from '@/models/Note.js';
import { MiEmoji } from '@/models/Emoji.js';
import { InternalStorageService } from '@/core/InternalStorageService.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { CloudflarePurgeService } from '@/core/CloudflarePurgeService.js';
import { ModerationLogService } from '@/core/ModerationLogService.js';
import DriveChart from '@/core/chart/charts/drive.js';
import PerUserDriveChart from '@/core/chart/charts/per-user-drive.js';
import { bindThis } from '@/decorators.js';

/** ゴミ箱に残す日数 */
export const DRIVE_TRASH_DAYS = 30;

const KEY_COLUMNS = [
	['accessKey', 'url', ''],
	['thumbnailAccessKey', 'thumbnailUrl', 'thumbnail-'],
	['webpublicAccessKey', 'webpublicUrl', 'webpublic-'],
] as const;

export function driveTrashExpiresAt(deletedAt: Date): Date {
	return new Date(deletedAt.getTime() + (DRIVE_TRASH_DAYS * 24 * 60 * 60 * 1000));
}

@Injectable()
export class DriveTrashService {
	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.db)
		private db: DataSource,

		@Inject(DI.driveTrashFilesRepository)
		private driveTrashFilesRepository: DriveTrashFilesRepository,

		private internalStorageService: InternalStorageService,
		private globalEventService: GlobalEventService,
		private driveFileEntityService: DriveFileEntityService,
		private customEmojiService: CustomEmojiService,
		private cloudflarePurgeService: CloudflarePurgeService,
		private moderationLogService: ModerationLogService,
		private driveChart: DriveChart,
		private perUserDriveChart: PerUserDriveChart,
	) {}

	/** 本人が消したとき、ゴミ箱に入れられるファイルか(サーバー内に保存したローカルユーザーのファイルだけ) */
	@bindThis
	public canTrash(file: MiDriveFile): boolean {
		return file.userId != null && file.userHost == null && file.storedInternal && !file.isLink && file.accessKey != null;
	}

	private cutoff(): Date {
		return new Date(Date.now() - (DRIVE_TRASH_DAYS * 24 * 60 * 60 * 1000));
	}

	@bindThis
	public trashUrl(key: string): string {
		return `${this.config.url}/drive-trash/${key}`;
	}

	/**
	 * ゴミ箱へ入れる。元の URL はこの時点で見えなくする(ファイルの鍵を作り直す)
	 */
	@bindThis
	public async moveToTrash(file: MiDriveFile): Promise<void> {
		const newFields: Partial<MiDriveFile> = {};
		const oldKeys: string[] = [];
		const newKeys: string[] = [];
		const oldUrls: string[] = [];

		try {
			for (const [keyColumn, urlColumn, prefix] of KEY_COLUMNS) {
				const oldKey = file[keyColumn];
				if (oldKey == null || (urlColumn !== 'url' && file[urlColumn] == null)) continue;
				const newKey = prefix + randomUUID();
				await this.linkFile(oldKey, newKey);
				oldKeys.push(oldKey);
				newKeys.push(newKey);
				oldUrls.push(file[urlColumn]!);
				newFields[keyColumn] = newKey;
				newFields[urlColumn] = `${this.config.url}/files/${newKey}`;
			}

			await this.db.transaction(async manager => {
				// 同じファイルへの二重の削除を、行ロックで 1 回にする
				const locked = await manager.findOne(MiDriveFile, { where: { id: file.id }, lock: { mode: 'pessimistic_write' } });
				if (locked == null) throw new Error('drive file is already deleted');

				// 直前の更新(センシティブの指定など)が消えないように、ロックした行から作る
				const data = { ...locked, ...newFields, user: null, folder: null } as MiDriveFile;
				const refs = await this.collectRefs(manager, locked);
				await manager.insert(MiDriveTrashFile, {
					id: file.id,
					userId: locked.userId!,
					deletedAt: new Date(),
					size: locked.size,
					accessKey: data.accessKey!,
					thumbnailAccessKey: data.thumbnailUrl ? data.thumbnailAccessKey : null,
					webpublicAccessKey: data.webpublicUrl ? data.webpublicAccessKey : null,
					data: data,
					refs: refs,
				});
				await manager.delete(MiDriveFile, { id: file.id });
			});
		} catch (err) {
			for (const key of newKeys) this.internalStorageService.del(key);
			throw err;
		}

		for (const key of oldKeys) this.internalStorageService.del(key);

		this.globalEventService.publishDriveStream(file.userId!, 'fileDeleted', file.id);

		// アイコンはメディアプロキシの URL で配られる
		await this.cloudflarePurgeService.purge([...oldUrls, this.driveFileEntityService.getPublicUrl(file, 'avatar')]);
	}

	private async linkFile(from: string, to: string): Promise<void> {
		const src = this.internalStorageService.resolvePath(from);
		const dst = this.internalStorageService.resolvePath(to);
		try {
			await fs.promises.link(src, dst);
		} catch (err) {
			// 元の実体が無いファイル(壊れた行)は、そのままゴミ箱に入れる
			if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
			await fs.promises.copyFile(src, dst);
		}
	}

	private async collectRefs(manager: EntityManager, file: MiDriveFile): Promise<DriveTrashRefs> {
		const id = file.id;
		const [avatarUsers, bannerUsers, channels, chatRooms, chatProfiles, chatMessages, pages, playlistItems, originalEmojis, publicEmojis] = [
			await manager.findBy(MiUserEntity, { avatarId: id }),
			await manager.findBy(MiUserEntity, { bannerId: id }),
			await manager.findBy(MiChannel, { bannerId: id }),
			await manager.findBy(MiChatRoom, { iconId: id }),
			await manager.findBy(MiChatProfile, { coverFileId: id }),
			await manager.findBy(MiChatMessage, { fileId: id }),
			await manager.findBy(MiPage, { eyeCatchingImageId: id }),
			await manager.findBy(MiPlaylistItem, { fileId: id }),
			await manager.findBy(MiEmoji, { originalUrl: file.url }),
			await manager.findBy(MiEmoji, { publicUrl: file.webpublicUrl ?? file.url }),
		] as const;

		return {
			avatarUsers: avatarUsers.map(x => ({ id: x.id, url: x.avatarUrl })),
			bannerUsers: bannerUsers.map(x => ({ id: x.id, url: x.bannerUrl })),
			channelIds: channels.map(x => x.id),
			chatRoomIds: chatRooms.map(x => x.id),
			chatProfileUserIds: chatProfiles.map(x => x.userId),
			chatMessageIds: chatMessages.map(x => x.id),
			pageIds: pages.map(x => x.id),
			playlistItems: playlistItems.map(x => ({ id: x.id, playlistId: x.playlistId, noteId: x.noteId, fileId: x.fileId, position: x.position })),
			originalEmojiIds: originalEmojis.map(x => x.id),
			originalEmojiUrl: file.url,
			publicEmojiIds: publicEmojis.map(x => x.id),
			publicEmojiUrl: file.webpublicUrl ?? file.url,
		};
	}

	/** 期限内の自分のゴミ箱 */
	@bindThis
	public async list(userId: MiUser['id'], limit: number, offset: number): Promise<MiDriveTrashFile[]> {
		return await this.driveTrashFilesRepository.find({
			where: { userId, deletedAt: MoreThan(this.cutoff()) },
			order: { deletedAt: 'DESC', id: 'DESC' },
			take: limit,
			skip: offset,
		});
	}

	@bindThis
	public async findOne(userId: MiUser['id'], id: string): Promise<MiDriveTrashFile | null> {
		return await this.driveTrashFilesRepository.findOneBy({ id, userId, deletedAt: MoreThan(this.cutoff()) });
	}

	@bindThis
	public async count(userId: MiUser['id']): Promise<number> {
		return await this.driveTrashFilesRepository.countBy({ userId, deletedAt: MoreThan(this.cutoff()) });
	}

	/** 添付していたノートの数 */
	@bindThis
	public async attachedNotesCount(userId: MiUser['id'], id: string): Promise<number> {
		return await this.db.getRepository(MiNote).createQueryBuilder('note')
			.where('note.userId = :userId', { userId })
			.andWhere(':file <@ note.fileIds', { file: [id] })
			.getCount();
	}

	/** 復元する。戻せた数を返す */
	@bindThis
	public async restore(user: { id: MiUser['id'] }, ids: string[]): Promise<number> {
		let restored = 0;
		let emojiChanged = false;

		for (const id of ids) {
			const result = await this.db.transaction(async manager => {
				const row = await manager.findOne(MiDriveTrashFile, {
					where: { id, userId: user.id, deletedAt: MoreThan(this.cutoff()) },
					lock: { mode: 'pessimistic_write' },
				});
				if (row == null) return null;

				const folderExists = row.data.folderId != null && await manager.existsBy(MiDriveFolder, { id: row.data.folderId, userId: user.id });
				const file = {
					...row.data,
					folderId: folderExists ? row.data.folderId : null,
					restoredAt: new Date(),
				};
				await manager.insert(MiDriveFile, file);
				await this.restoreRefs(manager, file, row.refs);
				await manager.delete(MiDriveTrashFile, { id });
				return { file, refs: row.refs };
			});
			if (result == null) continue;
			restored++;

			const { file, refs } = result;
			emojiChanged ||= refs.originalEmojiIds.length > 0 || refs.publicEmojiIds.length > 0;
			for (const x of [...refs.avatarUsers, ...refs.bannerUsers]) {
				this.globalEventService.publishInternalEvent('localUserUpdated', { id: x.id });
			}
			this.globalEventService.publishDriveStream(user.id, 'fileCreated', await this.driveFileEntityService.pack(file.id, { self: true }));
		}

		if (emojiChanged) await this.customEmojiService.localEmojisCache.refresh();

		return restored;
	}

	/** ゴミ箱にある間に別のファイルへ差し替えられていた所は、上書きしない */
	private async restoreRefs(manager: EntityManager, file: MiDriveFile, refs: DriveTrashRefs): Promise<void> {
		for (const x of refs.avatarUsers) {
			await manager.createQueryBuilder().update(MiUserEntity)
				.set({ avatarId: file.id, avatarUrl: this.driveFileEntityService.getPublicUrl(file, 'avatar'), avatarBlurhash: file.blurhash })
				.where('id = :id AND "avatarId" IS NULL AND "avatarUrl" IS NOT DISTINCT FROM :url', x)
				.execute();
		}
		for (const x of refs.bannerUsers) {
			await manager.createQueryBuilder().update(MiUserEntity)
				.set({ bannerId: file.id, bannerUrl: this.driveFileEntityService.getPublicUrl(file), bannerBlurhash: file.blurhash })
				.where('id = :id AND "bannerId" IS NULL AND "bannerUrl" IS NOT DISTINCT FROM :url', x)
				.execute();
		}
		if (refs.channelIds.length > 0) await manager.createQueryBuilder().update(MiChannel).set({ bannerId: file.id }).where('id IN (:...ids) AND "bannerId" IS NULL', { ids: refs.channelIds }).execute();
		if (refs.chatRoomIds.length > 0) await manager.createQueryBuilder().update(MiChatRoom).set({ iconId: file.id }).where('id IN (:...ids) AND "iconId" IS NULL', { ids: refs.chatRoomIds }).execute();
		if (refs.chatProfileUserIds.length > 0) await manager.createQueryBuilder().update(MiChatProfile).set({ coverFileId: file.id }).where('"userId" IN (:...ids) AND "coverFileId" IS NULL', { ids: refs.chatProfileUserIds }).execute();
		if (refs.chatMessageIds.length > 0) await manager.createQueryBuilder().update(MiChatMessage).set({ fileId: file.id }).where('id IN (:...ids) AND "fileId" IS NULL', { ids: refs.chatMessageIds }).execute();
		if (refs.pageIds.length > 0) await manager.createQueryBuilder().update(MiPage).set({ eyeCatchingImageId: file.id }).where('id IN (:...ids) AND "eyeCatchingImageId" IS NULL', { ids: refs.pageIds }).execute();
		for (const item of refs.playlistItems) {
			// 再生リストやノートが消えていたら戻さない
			if (!await manager.existsBy(MiPlaylist, { id: item.playlistId }) || !await manager.existsBy(MiNote, { id: item.noteId })) continue;
			await manager.createQueryBuilder().insert().into(MiPlaylistItem).values(item).orIgnore().execute();
		}
		if (refs.originalEmojiIds.length > 0) await manager.update(MiEmoji, { id: In(refs.originalEmojiIds), originalUrl: refs.originalEmojiUrl }, { originalUrl: file.url });
		if (refs.publicEmojiIds.length > 0) await manager.update(MiEmoji, { id: In(refs.publicEmojiIds), publicUrl: refs.publicEmojiUrl }, { publicUrl: file.webpublicUrl ?? file.url });
	}

	/** 本人が完全に削除する。消した数を返す */
	@bindThis
	public async deleteByOwner(userId: MiUser['id'], ids: string[]): Promise<number> {
		if (ids.length === 0) return 0;
		return await this.purge({ id: ids, userId });
	}

	/** モデレーターが他人のゴミ箱のファイルを消す。本人は戻せない */
	@bindThis
	public async deleteByModerator(id: string, moderator: MiUser): Promise<boolean> {
		const row = await this.driveTrashFilesRepository.findOneBy({ id });
		if (row == null) return false;
		// 間に本人が復元していたら 0 件。呼び出し側がドライブのファイルとして消し直す
		if (await this.purge({ id: [id] }) === 0) return false;
		const owner = await this.db.getRepository(MiUserEntity).findOneBy({ id: row.userId });
		await this.moderationLogService.log(moderator, 'deleteDriveFile', {
			fileId: id,
			fileUserId: row.userId,
			fileUserUsername: owner?.username ?? null,
			fileUserHost: owner?.host ?? null,
		});
		return true;
	}

	/** ドライブ側で消したファイルが、同時にゴミ箱へ入っていたら消す。消した数を返す */
	@bindThis
	public async purgeById(id: string): Promise<number> {
		return await this.purge({ id: [id] });
	}

	@bindThis
	public async purgeAllOfUser(userId: MiUser['id']): Promise<number> {
		return await this.purge({ userId });
	}

	@bindThis
	public async purgeExpired(): Promise<number> {
		return await this.purge({ expired: true });
	}

	/** 行を消してから実体を消す。消した行だけを扱うので、復元と重なっても実体を失わない */
	private async purge(cond: { id?: string[]; userId?: string; expired?: boolean }): Promise<number> {
		let total = 0;
		for (;;) {
			const rows = await this.driveTrashFilesRepository.find({
				where: {
					...(cond.id ? { id: In(cond.id) } : {}),
					...(cond.userId ? { userId: cond.userId } : {}),
					...(cond.expired ? { deletedAt: LessThan(this.cutoff()) } : {}),
				},
				order: { id: 'ASC' },
				take: 100,
			});
			if (rows.length === 0) break;

			for (const row of rows) {
				const result = await this.driveTrashFilesRepository.delete({ id: row.id, accessKey: row.accessKey });
				if (!result.affected) continue;
				for (const key of [row.accessKey, row.thumbnailAccessKey, row.webpublicAccessKey]) {
					if (key != null) this.internalStorageService.del(key);
				}
				this.driveChart.update(row.data, false);
				this.perUserDriveChart.update(row.data, false);
				total++;
			}
		}
		return total;
	}
}
