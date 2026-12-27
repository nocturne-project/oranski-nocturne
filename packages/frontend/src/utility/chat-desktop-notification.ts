/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import { chatNotificationContent } from '@@/js/chat-notification.js';
import { $i } from '@/i.js';

export function canRequestNotificationPermission(): boolean {
	return 'Notification' in window && window.Notification.permission === 'default';
}

// 画面を見ていないときに、チャットの新着をデスクトップ通知で出す。
// プッシュ通知(Service Worker)と同じ tag なので、両方届いても 1 つにまとまる。クリックは Service Worker が受ける。
export async function showChatDesktopNotification(message: Misskey.entities.ChatMessage): Promise<void> {
	if ($i == null) return;
	if (!('Notification' in window) || window.Notification.permission !== 'granted') return;
	if (!window.document.hidden && window.document.hasFocus()) return;
	if (!('serviceWorker' in window.navigator)) return;

	const registration = await window.navigator.serviceWorker.ready;
	const { title, body, icon, tag } = chatNotificationContent(message);
	await registration.showNotification(title, {
		body,
		icon,
		tag,
		data: { type: 'newChatMessage', body: message, userId: $i.id },
	});
}
