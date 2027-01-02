/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/** ライブラリから選んだものは、撮影から何分以内まで使えるか(画面の判定) */
export const LIBRARY_MAX_AGE_MS = 10 * 60 * 1000;
/** サーバー側は、確認画面に留まる時間のぶんだけ余裕を持つ */
export const LIBRARY_SERVER_MAX_AGE_MS = 15 * 60 * 1000;
/** 端末の時計が少し進んでいても通す */
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

// 時差の書かれていない撮影日時は日本時間とみなす(noc.ski の利用者の時間帯)
const DEFAULT_OFFSET = '+09:00';

/** sharp の metadata().exif(先頭は "Exif\\0\\0")から撮影日時(DateTimeOriginal)を読む */
export function captureDateFromExif(exif: Buffer | undefined): Date | null {
	if (exif == null) return null;
	const tiff = exif.subarray(0, 6).toString('latin1') === 'Exif\0\0' ? exif.subarray(6) : exif;
	try {
		const order = tiff.subarray(0, 2).toString('latin1');
		if (order !== 'II' && order !== 'MM') return null;
		const le = order === 'II';
		const u16 = (o: number) => le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o);
		const u32 = (o: number) => le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o);

		const find = (ifd: number, tag: number): number | null => {
			const count = u16(ifd);
			for (let i = 0; i < count; i++) {
				const entry = ifd + 2 + i * 12;
				if (u16(entry) === tag) return entry;
			}
			return null;
		};
		const ascii = (entry: number | null): string | null => {
			if (entry == null) return null;
			const length = u32(entry + 4);
			const at = length <= 4 ? entry + 8 : u32(entry + 8);
			return tiff.subarray(at, at + length).toString('latin1').replace(/\0+$/, '').trim();
		};

		const exifPointer = find(u32(4), 0x8769);
		if (exifPointer == null) return null;
		const exifIfd = u32(exifPointer + 8);
		const taken = ascii(find(exifIfd, 0x9003));
		const m = taken?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
		if (!m) return null;
		const offset = ascii(find(exifIfd, 0x9011));
		return validDate(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : DEFAULT_OFFSET}`);
	} catch {
		return null;
	}
}

/** ffprobe の format.tags から撮影日時を読む */
export function captureDateFromVideoTags(tags: Record<string, unknown> | undefined): Date | null {
	// iPhone の原本はこちらに時差つきで入る。creation_time は書き出し直した時刻になることがある
	for (const key of ['com.apple.quicktime.creationdate', 'creation_time']) {
		const value = tags?.[key];
		if (typeof value !== 'string') continue;
		const date = validDate(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
		if (date != null) return date;
	}
	return null;
}

function validDate(value: string): Date | null {
	const date = new Date(value);
	// 1990 年より前は、時計の初期値などの壊れた値
	return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1990 ? null : date;
}

export type CaptureCheck = 'ok' | 'unknown' | 'tooOld';

export function checkCaptureDate(captured: Date | null, now = Date.now()): CaptureCheck {
	if (captured == null || captured.getTime() - now > FUTURE_TOLERANCE_MS) return 'unknown';
	return now - captured.getTime() > LIBRARY_SERVER_MAX_AGE_MS ? 'tooOld' : 'ok';
}
