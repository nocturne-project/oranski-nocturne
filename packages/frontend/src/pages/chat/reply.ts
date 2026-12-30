/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import type { NormalizedChatMessage } from './room.vue';
import { i18n } from '@/i18n.js';

/** 引用の中身。送った後の分はサーバーが meta.reply に入れて返す */
export type ChatReply = {
	id: string;
	deleted?: boolean;
	secret?: boolean;
	fromUserId?: string;
	name?: string;
	kind?: 'text' | 'stamp' | 'image' | 'file';
	text?: string | null;
	emoji?: string | null;
	thumbnailUrl?: string | null;
};

/** スワイプで選んだメッセージを、入力欄の上に出す形にする */
export function toChatReply(message: NormalizedChatMessage | Misskey.entities.ChatMessage): ChatReply {
	const meta = (message as { meta?: Record<string, any> | null }).meta;
	const fromUser = message.fromUser;
	const stamp = meta?.type === 'stamp';
	const file = message.file;
	const image = file?.type.startsWith('image/') === true;
	return {
		id: message.id,
		fromUserId: message.fromUserId,
		name: fromUser?.name ?? fromUser?.username ?? '',
		kind: stamp ? 'stamp' : image ? 'image' : file != null ? 'file' : 'text',
		text: stamp ? null : message.text ?? (file != null && !image ? file.name : null),
		emoji: stamp ? meta.emoji : null,
		thumbnailUrl: image && !file.isSensitive ? file.thumbnailUrl : null,
	};
}

/** 本文が無い・出せないときに代わりに出す言葉。本文を出すときは null */
export function replyFallbackText(reply: ChatReply): string | null {
	if (reply.deleted) return i18n.ts._chat.deletedReplyTarget;
	if (reply.secret) return i18n.ts._chat.secretReplyTarget;
	if (reply.text != null && reply.text !== '') return null;
	if (reply.kind === 'stamp') return i18n.ts._chat.stamp;
	if (reply.kind === 'image') return i18n.ts.image;
	return i18n.ts.file;
}
