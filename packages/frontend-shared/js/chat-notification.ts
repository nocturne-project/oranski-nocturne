/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// チャットの新着の通知の文面。Service Worker のプッシュ通知と、画面が裏にあるときのデスクトップ通知で同じものを使う。

type ChatNotificationMessage = {
	text?: string | null;
	file?: unknown;
	meta?: { secret?: boolean } | null;
	fromUserId: string;
	toRoomId?: string | null;
	toRoom?: { name: string } | null;
	fromUser: { name?: string | null; username: string; avatarUrl?: string | null };
};

export function chatNotificationContent(message: ChatNotificationMessage) {
	const sender = message.fromUser.name || message.fromUser.username;
	// 内緒の会話は、ロック画面などに中身が残らないように本文を載せない
	const body = message.meta?.secret ? '内緒の会話の新しいメッセージ'
		: message.text ? message.text
		: message.file ? 'ファイル'
		: '新しいメッセージ';

	return {
		title: message.toRoom != null ? `${message.toRoom.name}: ${sender}` : sender,
		body,
		icon: message.fromUser.avatarUrl ?? undefined,
		tag: message.toRoomId != null ? `chat:room:${message.toRoomId}` : `chat:user:${message.fromUserId}`,
	};
}
