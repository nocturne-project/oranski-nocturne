/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { url } from '@@/js/config.js';

const jst = new Intl.DateTimeFormat('ja-JP', {
	timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit',
});

export function num(n: number): string {
	return n.toLocaleString('ja-JP');
}

export function dateTime(iso: string): { full: string; monthDay: string; time: string } {
	const p = Object.fromEntries(jst.formatToParts(new Date(iso)).map(x => [x.type, x.value]));
	const time = `${Number(p.hour)}:${p.minute}`;
	return { full: `${p.year}/${p.month}/${p.day} ${time}`, monthDay: `${Number(p.month)}/${Number(p.day)}`, time };
}

export function clock(sec: number): string {
	const s = Math.max(0, Math.floor(sec));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function argmax(list: number[]): number {
	return list.reduce((best, v, i) => v > list[best] ? i : best, 0);
}

export function recapUrl(slug: string, battle = false): string {
	return `${url}/2026/${battle ? 'vs/' : ''}${slug}`;
}
