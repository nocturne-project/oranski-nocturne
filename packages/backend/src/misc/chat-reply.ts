/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// チャットの返信。保存するのは meta.replyId だけで、引用の中身は読み出すたびに元のメッセージから作る。
// (元を消した・内緒の会話で期限が切れた後に、本文が引用として残らないようにする)

export const REPLY_TEXT_MAX = 200;

type ReplySource = {
	fromUserId: string;
	toUserId: string | null;
	toRoomId: string | null;
	isSystemMessage: boolean;
	expiresAt: Date | null;
};

export type ChatReplyPreview =
	| { id: string; deleted: true }
	| {
		id: string;
		deleted: false;
		/** 内緒の会話(24 時間で消える)のメッセージ。本文・画像は引用に載せない */
		secret: boolean;
		fromUserId: string;
		name: string;
		kind: 'text' | 'stamp' | 'image' | 'file';
		text: string | null;
		emoji: string | null;
		thumbnailUrl: string | null;
	};

export function isExpiredMessage(message: { expiresAt: Date | null }, now = Date.now()): boolean {
	return message.expiresAt != null && message.expiresAt.getTime() <= now;
}

/** 返信先にできるのは、同じ会話の、消えていない普通のメッセージだけ */
export function canReplyTo(target: ReplySource, meId: string, dest: { toUserId: string } | { toRoomId: string }, now = Date.now()): boolean {
	if (target.isSystemMessage || isExpiredMessage(target, now)) return false;
	if ('toRoomId' in dest) return target.toRoomId === dest.toRoomId;
	return (target.fromUserId === meId && target.toUserId === dest.toUserId) ||
		(target.fromUserId === dest.toUserId && target.toUserId === meId);
}

/** 読み出すときにも、引用元が同じ会話かを確かめる(他の会話の本文が引用に出ないように) */
export function isSameConversation(message: Pick<ReplySource, 'fromUserId' | 'toUserId' | 'toRoomId'>, target: ReplySource, now = Date.now()): boolean {
	const dest = message.toRoomId != null ? { toRoomId: message.toRoomId } : { toUserId: message.toUserId! };
	return canReplyTo(target, message.fromUserId, dest, now);
}

export function replyIdOf(meta: Record<string, any> | null | undefined): string | null {
	return typeof meta?.replyId === 'string' ? meta.replyId : null;
}
