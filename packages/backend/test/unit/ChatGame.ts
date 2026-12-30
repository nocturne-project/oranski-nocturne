/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { isJankenFinished, jankenWinningHand, publicChatMeta, rollDice } from '@/misc/chat-game.js';
import { canReplyTo, isSameConversation, replyIdOf } from '@/misc/chat-reply.js';
import { ChatEntityService } from '@/core/entities/ChatEntityService.js';

describe('chat-game', () => {
	const janken = (choices: Record<string, number>, closesAt = new Date(Date.now() + 30000).toISOString()) =>
		({ type: 'janken' as const, closesAt, participants: ['a', 'b'], choices });

	test('サイコロは 1〜面数', () => {
		expect(rollDice(3, 6, () => 0)).toEqual([1, 1, 1]);
		expect(rollDice(2, 100, max => max - 1)).toEqual([100, 100]);
	});

	test('じゃんけんの手は結果が出るまで返さない', () => {
		const pub = publicChatMeta(janken({ a: 0 }), 'b');
		expect(pub?.finished).toBe(false);
		expect(pub?.choices).toBeUndefined();
		expect(pub?.myChoice).toBeNull();
		expect(JSON.stringify(pub)).not.toContain('"a":0');
	});

	test('全員が出すか締切で結果が出る', () => {
		expect(isJankenFinished(janken({ a: 0, b: 1 }))).toBe(true);
		expect(isJankenFinished(janken({ a: 0 }, new Date(Date.now() - 1).toISOString()))).toBe(true);
		expect(publicChatMeta(janken({ a: 0, b: 1 }))?.winningHand).toBe(0);
		expect(jankenWinningHand({ a: 2, b: 0 })).toBe(2);
		expect(jankenWinningHand({ a: 1, b: 1 })).toBeNull();
		expect(jankenWinningHand({ a: 0, b: 1, c: 2 })).toBeNull();
	});

	test('アンケートは数だけ返し、誰が入れたかは返さない', () => {
		const pub = publicChatMeta({ type: 'poll', question: 'q', options: ['x', 'y'], closesAt: null, choices: { a: 1, b: 1 } }, 'a');
		expect(pub).toEqual({ type: 'poll', question: 'q', options: ['x', 'y'], closesAt: null, closed: false, counts: [0, 2], total: 2, myChoice: 1 });
	});
});

describe('chat-reply', () => {
	const msg = (over: Record<string, unknown> = {}) =>
		({ id: 't', fromUserId: 'a', toUserId: 'b' as string | null, toRoomId: null as string | null, isSystemMessage: false, expiresAt: null as Date | null, text: 'ないしょの本文', meta: null, file: null, fileId: null, reactions: [], reads: [], fromUser: { name: 'こはる', username: 'koharu' }, ...over });

	test('送信先と同じ会話のメッセージだけに返信できる', () => {
		expect(canReplyTo(msg(), 'a', { toUserId: 'b' })).toBe(true);
		expect(canReplyTo(msg(), 'b', { toUserId: 'a' })).toBe(true);
		expect(canReplyTo(msg(), 'a', { toUserId: 'c' })).toBe(false);
		expect(canReplyTo(msg(), 'c', { toUserId: 'b' })).toBe(false);
		expect(canReplyTo(msg({ toUserId: null, toRoomId: 'r' }), 'c', { toRoomId: 'r' })).toBe(true);
		expect(canReplyTo(msg({ toUserId: null, toRoomId: 'r' }), 'c', { toRoomId: 's' })).toBe(false);
		expect(canReplyTo(msg(), 'a', { toRoomId: 'r' })).toBe(false);
	});

	test('知らせと期限切れには返信できない', () => {
		expect(canReplyTo(msg({ isSystemMessage: true }), 'a', { toUserId: 'b' })).toBe(false);
		expect(canReplyTo(msg({ expiresAt: new Date(Date.now() - 1) }), 'a', { toUserId: 'b' })).toBe(false);
		expect(replyIdOf({ replyId: 'x' })).toBe('x');
		expect(replyIdOf({ type: 'stamp' })).toBeNull();
	});

	// 読み出し時の引用。DB の代わりに、返信先を返すだけのリポジトリを渡す
	const pack = async (target: ReturnType<typeof msg> | null, message = msg({ id: 'm', fromUserId: 'b', toUserId: 'a', text: 'わかった', meta: { replyId: 't' } })) => {
		const service = new ChatEntityService(
			{ find: async () => target == null ? [] : [target] } as never,
			null as never, null as never, null as never, null as never, null as never,
			{ parse: () => ({ date: new Date(0) }) } as never,
		);
		return await service.packMessageLiteFor1on1(message as never);
	};

	test('同じ会話の返信先は引用を付ける', async () => {
		const packed = await pack(msg());
		expect(packed.meta?.reply).toMatchObject({ deleted: false, secret: false, name: 'こはる', text: 'ないしょの本文' });
		expect(isSameConversation(msg({ fromUserId: 'b', toUserId: 'a' }), msg())).toBe(true);
	});

	test('別の会話・削除・期限切れの返信先は、本文を出さない', async () => {
		for (const target of [msg({ toUserId: 'c' }), msg({ toUserId: null, toRoomId: 'r' }), msg({ expiresAt: new Date(Date.now() - 1) }), null]) {
			const packed = await pack(target);
			expect(packed.meta?.reply).toEqual({ id: 't', deleted: true });
			expect(JSON.stringify(packed)).not.toContain('ないしょの本文');
		}
	});

	test('内緒の会話のメッセージは、引用に本文を載せない', async () => {
		const packed = await pack(msg({ expiresAt: new Date(Date.now() + 60000) }));
		expect(packed.meta?.reply).toMatchObject({ deleted: false, secret: true, text: null, thumbnailUrl: null });
		expect(JSON.stringify(packed)).not.toContain('ないしょの本文');
	});
});
