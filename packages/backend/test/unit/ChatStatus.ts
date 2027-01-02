/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import { describe, expect, test } from 'vitest';
import { captureDateFromExif, captureDateFromVideoTags, checkCaptureDate } from '@/misc/capture-date.js';

/** DateTimeOriginal(と時差)だけを持つ EXIF を組み立てる */
function exif(date: string, offset?: string, le = true): Buffer {
	const tiff = Buffer.alloc(128);
	const u16 = (v: number, o: number) => le ? tiff.writeUInt16LE(v, o) : tiff.writeUInt16BE(v, o);
	const u32 = (v: number, o: number) => le ? tiff.writeUInt32LE(v, o) : tiff.writeUInt32BE(v, o);
	const entry = (at: number, tag: number, type: number, count: number, value: number) => {
		u16(tag, at); u16(type, at + 2); u32(count, at + 4); u32(value, at + 8);
	};
	tiff.write(le ? 'II' : 'MM', 0, 'latin1');
	u16(42, 2);
	u32(8, 4);
	u16(1, 8); // IFD0
	entry(10, 0x8769, 4, 1, 26);
	u16(offset ? 2 : 1, 26); // Exif IFD
	entry(28, 0x9003, 2, 20, 60);
	if (offset) entry(40, 0x9011, 2, 7, 90);
	tiff.write(`${date}\0`, 60, 'latin1');
	if (offset) tiff.write(`${offset}\0`, 90, 'latin1');
	return Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
}

describe('チャットの一言の写真・動画の撮影日時', () => {
	test('EXIF の撮影日時は、時差があればそれを使い、無ければ日本時間とみなす', () => {
		expect(captureDateFromExif(exif('2027:01:01 17:12:00', '+00:00'))?.toISOString()).toBe('2027-01-01T17:12:00.000Z');
		expect(captureDateFromExif(exif('2027:01:01 17:12:00'))?.toISOString()).toBe('2027-01-01T08:12:00.000Z');
		expect(captureDateFromExif(exif('2027:01:01 17:12:00', '+09:00', false))?.toISOString()).toBe('2027-01-01T08:12:00.000Z');
	});

	test('EXIF が無い・壊れているものは分からない', () => {
		expect(captureDateFromExif(undefined)).toBeNull();
		expect(captureDateFromExif(Buffer.from('Exif\0\0II', 'latin1'))).toBeNull();
		expect(captureDateFromExif(exif('0000:00:00 00:00:00'))).toBeNull();
	});

	test('動画は時差つきの撮影日時を優先する', () => {
		expect(captureDateFromVideoTags({
			'com.apple.quicktime.creationdate': '2027-01-01T17:12:00+0900',
			creation_time: '2027-01-01T09:00:00.000000Z',
		})?.toISOString()).toBe('2027-01-01T08:12:00.000Z');
		expect(captureDateFromVideoTags({ creation_time: '2027-01-01T09:00:00.000000Z' })?.toISOString()).toBe('2027-01-01T09:00:00.000Z');
		expect(captureDateFromVideoTags({ creation_time: '1970-01-01T00:00:00Z' })).toBeNull();
		expect(captureDateFromVideoTags(undefined)).toBeNull();
	});

	test('撮影から 15 分を超えたら使えない。未来や不明も使えない', () => {
		const now = Date.parse('2027-01-01T08:00:00Z');
		const at = (min: number) => new Date(now - min * 60 * 1000);
		expect(checkCaptureDate(at(10), now)).toBe('ok');
		expect(checkCaptureDate(at(15), now)).toBe('ok');
		expect(checkCaptureDate(at(16), now)).toBe('tooOld');
		expect(checkCaptureDate(at(-3), now)).toBe('ok');
		expect(checkCaptureDate(at(-30), now)).toBe('unknown');
		expect(checkCaptureDate(null, now)).toBe('unknown');
	});
});
