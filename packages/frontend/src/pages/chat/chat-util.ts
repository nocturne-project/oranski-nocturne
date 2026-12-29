/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { i18n } from '@/i18n.js';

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

// ピン留めの付け外しの知らせ。保存される本文は日本語なので、表示は閲覧者の言語で組み立てる
export function pinNoticeText(message: unknown): string | null {
	const m = message as { meta?: Record<string, any> | null; fromUser?: { name?: string | null; username: string } | null };
	if (m.meta?.type !== 'pinChange') return null;
	const name = m.fromUser?.name || m.fromUser?.username || '';
	return m.meta.isPinned ? i18n.tsx._chat.userPinnedMessage({ name }) : i18n.tsx._chat.userUnpinnedMessage({ name });
}
