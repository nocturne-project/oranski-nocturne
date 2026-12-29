/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// ミニプレイヤーの状態。再生の要素はアプリの最上位(MkMiniPlayer)に 1 つだけあり、
// 画面の移動で作り直さず、DOM も移さない(移すと iOS で止まる)。

import { reactive } from 'vue';
import * as Misskey from 'misskey-js';
import { shouldHideFileByDefault } from '@/utility/sensitive-file.js';

export type MiniPlayerTrack = {
	file: Misskey.entities.DriveFile;
	/** 一覧の見出し(無ければファイル名) */
	title?: string;
	/** 投稿者の表示名など */
	subtitle?: string;
	/** 投稿者(題名と投稿者名の絵文字を、タイムラインと同じ表示にする) */
	author?: Misskey.entities.UserLite;
	/** 元の投稿 */
	noteId?: string;
	/** 閲覧注意の映像を見せてよいか(再生を始めた画面ですでに開いていた) */
	revealed?: boolean;
	/** プレイリストから再生しているときの項目 */
	playlistItemId?: string;
	/** 再生元のプレイリスト(プレイヤーに名前を出す) */
	playlist?: { id: string; name: string; author?: Misskey.entities.UserLite };
	/** 再生のたびに、まだ見られるかを確かめる(false なら飛ばす) */
	verify?: () => Promise<boolean>;
};

export type MiniPlayerLoop = 'off' | 'all' | 'one';

export const miniPlayer = reactive({
	queue: [] as MiniPlayerTrack[],
	index: -1,
	playing: false,
	time: 0,
	duration: 0,
	failed: false,
	compact: false,
	loop: 'off' as MiniPlayerLoop,
	shuffle: false,
	/** 再生を始めるたびに増える。開いているメディアの全画面表示を閉じる合図 */
	startCount: 0,
});

// ランダム再生の順番(queue の添字)
let order: number[] = [];
let media: HTMLVideoElement | null = null;

export function currentTrack(): MiniPlayerTrack | null {
	return miniPlayer.queue[miniPlayer.index] ?? null;
}

export function isVideoTrack(track: MiniPlayerTrack): boolean {
	return track.file.type.startsWith('video');
}

export function needsReveal(track: MiniPlayerTrack): boolean {
	return !track.revealed && isVideoTrack(track) && shouldHideFileByDefault(track.file);
}

export function registerMiniPlayerElement(el: HTMLVideoElement | null): void {
	media = el;
}

function shuffled(length: number, first: number): number[] {
	const rest = Array.from({ length }, (_, i) => i).filter(i => i !== first);
	for (let i = rest.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[rest[i], rest[j]] = [rest[j], rest[i]];
	}
	return [first, ...rest];
}

// 表示用の名前。音声・動画の拡張子は出さない
export function displayFileName(name: string): string {
	return name.replace(/(?<=.)\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|m4v|webm|mov|mpe?g)$/i, '');
}

function mediaSessionUpdate(track: MiniPlayerTrack): void {
	if (!('mediaSession' in navigator)) return;
	navigator.mediaSession.metadata = new MediaMetadata({
		title: displayFileName(track.title ?? track.file.name),
		artist: track.subtitle ?? '',
	});
	const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
		['play', () => { play(); }],
		['pause', () => { media?.pause(); }],
		['previoustrack', miniPlayer.queue.length > 1 ? () => prev() : null],
		['nexttrack', miniPlayer.queue.length > 1 ? () => next() : null],
		['seekto', (details) => { if (details.seekTime != null) seek(details.seekTime); }],
	];
	for (const [action, handler] of handlers) {
		try {
			navigator.mediaSession.setActionHandler(action, handler);
		} catch {
			// 対応していない操作は無視する
		}
	}
}

// iOS は利用者の操作の中で呼ばないと鳴らさないので、非同期を挟まずに src の設定と play を行う
function load(index: number, startAt = 0): void {
	const track = miniPlayer.queue[index];
	if (track == null || media == null) return;
	miniPlayer.index = index;
	miniPlayer.failed = false;
	miniPlayer.time = startAt;
	miniPlayer.duration = 0;
	media.src = startAt > 0 ? `${track.file.url}#t=${startAt}` : track.file.url;
	mediaSessionUpdate(track);
	play();
	// 再生の開始を待たせると iOS で鳴らないので、鳴らしながら確かめる
	track.verify?.().then(ok => {
		if (!ok) drop(track);
	});
}

// 見られなくなった曲を外して次へ進む
function drop(track: MiniPlayerTrack): void {
	const at = miniPlayer.queue.findIndex(x => x.playlistItemId === track.playlistItemId);
	if (at < 0) return;
	const wasCurrent = at === miniPlayer.index;
	miniPlayer.queue.splice(at, 1);
	if (miniPlayer.queue.length === 0) {
		closeMiniPlayer();
		return;
	}
	if (at < miniPlayer.index) miniPlayer.index--;
	order = miniPlayer.shuffle ? shuffled(miniPlayer.queue.length, Math.min(at, miniPlayer.queue.length - 1)) : [];
	if (wasCurrent) load(at % miniPlayer.queue.length);
}

export function playInMiniPlayer(tracks: MiniPlayerTrack[], index = 0, options: { startAt?: number; shuffle?: boolean } = {}): void {
	if (tracks.length === 0) return;
	miniPlayer.queue = tracks;
	miniPlayer.shuffle = options.shuffle ?? false;
	const first = miniPlayer.shuffle ? Math.floor(Math.random() * tracks.length) : index;
	order = miniPlayer.shuffle ? shuffled(tracks.length, first) : [];
	miniPlayer.startCount++;
	load(first, options.startAt);
}

export function play(): void {
	// 自動再生が止められた場合は、再生ボタンが出たままになる
	media?.play().catch(() => {});
}

export function togglePlay(): void {
	if (media == null) return;
	if (media.paused) play();
	else media.pause();
}

export function seek(seconds: number): void {
	if (media == null || !Number.isFinite(seconds)) return;
	media.currentTime = Math.max(0, Math.min(seconds, miniPlayer.duration || seconds));
	miniPlayer.time = media.currentTime;
}

export function setShuffle(value: boolean): void {
	miniPlayer.shuffle = value;
	order = value ? shuffled(miniPlayer.queue.length, miniPlayer.index) : [];
}

export function cycleLoop(): void {
	miniPlayer.loop = miniPlayer.loop === 'off' ? 'all' : miniPlayer.loop === 'all' ? 'one' : 'off';
}

function step(delta: 1 | -1, wrap: boolean): boolean {
	const length = miniPlayer.queue.length;
	const sequence = miniPlayer.shuffle && order.length === length ? order : miniPlayer.queue.map((_, i) => i);
	let at = sequence.indexOf(miniPlayer.index) + delta;
	if (at < 0 || at >= length) {
		if (!wrap) return false;
		at = (at + length) % length;
	}
	load(sequence[at]);
	return true;
}

export function next(): void {
	step(1, true);
}

export function prev(): void {
	if (miniPlayer.time > 3 || miniPlayer.queue.length === 1) seek(0);
	else step(-1, true);
}

export function onEnded(): void {
	if (miniPlayer.loop === 'one') {
		seek(0);
		play();
	} else {
		step(1, miniPlayer.loop === 'all');
	}
}

export function onError(): void {
	const track = currentTrack();
	if (track == null) return;
	// プレイリストでは、再生できない曲を外して次へ進む(1 曲だけなら失敗を知らせる)
	if (track.playlist != null && miniPlayer.queue.length > 1) drop(track);
	else miniPlayer.failed = true;
}

export function closeMiniPlayer(): void {
	miniPlayer.queue = [];
	miniPlayer.index = -1;
	miniPlayer.playing = false;
	order = [];
	if (media != null) {
		media.pause();
		media.removeAttribute('src');
		media.load();
	}
	if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

// 画面内で開いているメディアのうち、このファイルを再生中のものの位置
export function playingPositionOf(url: string): number {
	for (const el of window.document.querySelectorAll<HTMLMediaElement>('video, audio')) {
		if (el === media) continue;
		if (el.currentSrc === url && el.currentTime > 0 && !el.ended) return el.currentTime;
	}
	return 0;
}

// 同時に鳴るのは 1 つ
window.document.addEventListener('play', (ev) => {
	const target = ev.target;
	if (!(target instanceof HTMLMediaElement)) return;
	if (target === media) {
		for (const other of window.document.querySelectorAll<HTMLMediaElement>('video, audio')) {
			if (other !== media && !other.muted && !other.paused) other.pause();
		}
	} else if (!target.muted) {
		media?.pause();
	}
}, true);
