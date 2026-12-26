/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

const pad = (n: number) => String(n).padStart(2, '0');
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

export function chatDate(iso: string): string {
	const d = new Date(iso);
	return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}(${WEEK[d.getDay()]})`;
}

export function chatTime(iso: string): string {
	const d = new Date(iso);
	return `${d.getHours()}:${pad(d.getMinutes())}`;
}

export function chatDateTime(iso: string): string {
	const d = new Date(iso);
	return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${chatTime(iso)}`;
}
