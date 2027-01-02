/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import { chatTime } from '../chat-util.js';
import { i18n } from '@/i18n.js';
import { apiUrl } from '@@/js/config.js';
import { ensureSignin } from '@/i.js';
import { handleTermsConsentError } from '@/utility/misskey-api.js';

export type StatusMedia = { type: 'image' | 'video'; url: string };
export type StatusSource = 'camera' | 'library';
export type StatusEntry = { id: string; text: string; expiresAt: string; media: StatusMedia | null; marked?: boolean };

/** 一言 1 件のリアクションとコメント。他人の一言では自分の分だけが返る */
export type StatusInteractions = {
	own: boolean;
	canComment: boolean;
	myReaction: string | null;
	reactions: { user: Misskey.entities.UserLite; reaction: string }[];
	comments: { id: string; createdAt: string; user: Misskey.entities.UserLite; text: string }[];
};

export const STATUS_VIDEO_SECONDS = 2;
export const LIBRARY_MAX_AGE_MS = 10 * 60 * 1000;
export const STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

export async function postStatusMedia(options: { status: string; file: Blob; source: StatusSource; start: number }): Promise<void> {
	const $i = ensureSignin();
	const form = new FormData();
	form.append('i', $i.token);
	form.append('status', options.status);
	form.append('source', options.source);
	form.append('start', String(options.start));
	// ファイルは最後に入れる(サーバーは、ファイルより前の項目だけを読む)
	form.append('file', options.file, 'status');
	const res = await window.fetch(`${apiUrl}/chat/status/create`, { method: 'POST', body: form, credentials: 'omit' });
	if (res.ok) return;
	const body = await res.json().catch(() => null);
	const error = body?.error ?? { code: res.status === 413 ? 'FILE_TOO_LARGE' : 'UNKNOWN' };
	handleTermsConsentError(error, $i.token);
	throw error;
}

/** ライブラリから選んだファイルの撮影日時。分からなければ null */
export async function readCaptureDate(file: File): Promise<Date | null> {
	try {
		if (file.type === 'image/jpeg') return await readJpegDate(file);
		if (file.type === 'video/mp4' || file.type === 'video/quicktime') return await readMovieDate(file);
	} catch {
		return null;
	}
	return null;
}

async function bytes(file: Blob, start: number, end: number): Promise<DataView> {
	return new DataView(await file.slice(start, end).arrayBuffer());
}

const text = (view: DataView, at: number, length: number) =>
	String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, Math.max(0, Math.min(length, view.byteLength - at))));

async function readJpegDate(file: File): Promise<Date | null> {
	const view = await bytes(file, 0, 512 * 1024);
	let at = 2;
	while (at + 10 < view.byteLength && view.getUint8(at) === 0xff) {
		const marker = view.getUint8(at + 1);
		const size = view.getUint16(at + 2);
		if (marker === 0xe1 && text(view, at + 4, 4) === 'Exif') return readTiffDate(new DataView(view.buffer, at + 10, Math.min(size - 8, view.byteLength - at - 10)));
		if (marker === 0xda) break;
		at += 2 + size;
	}
	return null;
}

function readTiffDate(tiff: DataView): Date | null {
	const le = text(tiff, 0, 2) === 'II';
	const u16 = (o: number) => tiff.getUint16(o, le);
	const u32 = (o: number) => tiff.getUint32(o, le);
	const find = (ifd: number, tag: number) => {
		for (let i = 0; i < u16(ifd); i++) {
			const entry = ifd + 2 + i * 12;
			if (u16(entry) === tag) return entry;
		}
		return null;
	};
	const ascii = (entry: number | null) => {
		if (entry == null) return null;
		const length = u32(entry + 4);
		return text(tiff, length <= 4 ? entry + 8 : u32(entry + 8), length).replace(/\0+$/, '').trim();
	};
	const pointer = find(u32(4), 0x8769);
	if (pointer == null) return null;
	const ifd = u32(pointer + 8);
	const m = ascii(find(ifd, 0x9003))?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
	if (!m) return null;
	const offset = ascii(find(ifd, 0x9011));
	const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+09:00'}`);
	return Number.isNaN(date.getTime()) ? null : date;
}

/** MP4 / MOV の moov > mvhd の作成日時(1904 年からの秒) */
async function readMovieDate(file: File): Promise<Date | null> {
	let at = 0;
	let end = file.size;
	for (let guard = 0; guard < 200 && at + 8 <= end; guard++) {
		const head = await bytes(file, at, at + 32);
		let size = head.getUint32(0);
		const type = text(head, 4, 4);
		let header = 8;
		if (size === 1) {
			size = Number(head.getBigUint64(8));
			header = 16;
		}
		if (size === 0) size = end - at;
		if (size < header) return null;
		if (type === 'moov') {
			end = at + size;
			at += header;
			continue;
		}
		if (type === 'mvhd') {
			const version = head.getUint8(header);
			const seconds = version === 1 ? Number(head.getBigUint64(header + 4)) : head.getUint32(header + 4);
			const date = new Date((seconds - 2082844800) * 1000);
			return date.getUTCFullYear() < 1990 ? null : date;
		}
		at += size;
	}
	return null;
}

export function postedAt(entry: StatusEntry): Date {
	return new Date(new Date(entry.expiresAt).getTime() - STATUS_LIFETIME_MS);
}

/** 今日なら時刻、それより前(24 時間以内なので昨日)なら「昨日」を付ける */
export function shortTime(date: Date): string {
	const time = chatTime(date.toISOString());
	return date.toDateString() === new Date().toDateString() ? time : i18n.tsx._chatStatus.yesterdayAt({ time });
}
