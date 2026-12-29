/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// プレイリストの API と、投稿の添付を追加するメニュー
// 本家の型生成を通していないため、misskeyApi は any で呼ぶ

import * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { shouldHideFileByDefault } from '@/utility/sensitive-file.js';
import * as os from '@/os.js';

export type PlaylistVisibility = 'private' | 'followers' | 'mutual' | 'public';

export const playlistVisibilities: PlaylistVisibility[] = ['private', 'followers', 'mutual', 'public'];

export type Playlist = {
	id: string;
	name: string;
	visibility: PlaylistVisibility;
	itemCount: number;
	/** 一覧だけ。中身の多い方 */
	kind?: 'audio' | 'video' | null;
	/** 一覧だけ。サムネイルのある曲 */
	covers?: CoverSource[];
};

export type CoverSource = {
	id: string;
	thumbnailUrl: string;
	isSensitive: boolean;
};

export type PlaylistItem = {
	id: string;
	available: boolean;
	noteId?: string;
	cw?: string | null;
	file?: Misskey.entities.DriveFile;
	user?: Misskey.entities.UserLite;
};

export type PlaylistDetail = Playlist & {
	isOwner: boolean;
	user: Misskey.entities.UserLite;
	items: PlaylistItem[];
};

export function playlistApi<T>(endpoint: string, params: Record<string, unknown> = {}): Promise<T> {
	return misskeyApi(`playlists/${endpoint}` as any, params as any) as Promise<T>;
}

export function visibilityLabel(visibility: PlaylistVisibility): string {
	return i18n.ts._playlist._visibility[visibility];
}

export function playableFiles(note: Misskey.entities.Note): Misskey.entities.DriveFile[] {
	if (note.visibility !== 'public' && note.visibility !== 'home') return [];
	return (note.files ?? []).filter(f => f.type.startsWith('audio/') || f.type.startsWith('video/'));
}

/**
 * 曲のサムネイル。動画だけが持つ(音声の thumbnailUrl は画像でないことがある)。
 * CW の付いた曲は出さない。閲覧注意は hidden にして、画像を読み込ませない
 */
export function thumbnailOf(item: PlaylistItem): { url: string | null; hidden: boolean } {
	if (!item.available || item.file == null) return { url: null, hidden: false };
	if (item.cw != null || shouldHideFileByDefault(item.file)) return { url: null, hidden: true };
	return { url: item.file.type.startsWith('video/') ? item.file.thumbnailUrl : null, hidden: false };
}

export function isHiddenCover(cover: CoverSource): boolean {
	return shouldHideFileByDefault(cover as unknown as Misskey.entities.DriveFile);
}

function errorText(err: unknown): string {
	const code = (err as { code?: string } | null)?.code;
	if (code === 'ALREADY_ADDED') return i18n.ts._playlist.alreadyAdded;
	if (code === 'TOO_MANY_ITEMS' || code === 'TOO_MANY_PLAYLISTS') return i18n.ts._playlist.tooMany;
	if (code === 'CANNOT_ADD') return i18n.ts._playlist.cannotAdd;
	if (code === 'RATE_LIMIT_EXCEEDED') return i18n.ts._playlist.rateLimit;
	return i18n.ts.somethingHappened;
}

/** 失敗は画面の言葉で知らせる。成功したら true */
export async function runPlaylistAction(action: () => Promise<unknown>): Promise<boolean> {
	try {
		await action();
		return true;
	} catch (err) {
		await os.alert({ type: 'error', text: errorText(err) });
		return false;
	}
}

export async function createPlaylist(): Promise<Playlist | null> {
	const { canceled, result } = await os.inputText({ title: i18n.ts._playlist.create, placeholder: i18n.ts._playlist.name, maxLength: 100 });
	if (canceled || result == null || result.trim() === '') return null;
	let created: Playlist | null = null;
	await runPlaylistAction(async () => {
		created = await playlistApi<Playlist>('create', { name: result.trim() });
	});
	return created;
}

/** 投稿の動画・音声を、選んだプレイリストに追加する */
export async function addNoteFileToPlaylist(noteId: string, file: Misskey.entities.DriveFile): Promise<void> {
	let playlists: Playlist[] = [];
	if (!await runPlaylistAction(async () => { playlists = await playlistApi<Playlist[]>('list'); })) return;

	const { canceled, result } = await os.select({
		title: i18n.ts._playlist.addTo,
		text: file.name,
		items: [
			...playlists.map(p => ({ value: p.id, label: p.name })),
			{ value: '', label: i18n.ts._playlist.create },
		],
		default: playlists[0]?.id ?? '',
	});
	if (canceled || result == null) return;

	const playlistId = result === '' ? (await createPlaylist())?.id : result;
	if (playlistId == null) return;
	if (await runPlaylistAction(() => playlistApi('add-item', { playlistId, noteId, fileId: file.id }))) os.success();
}
