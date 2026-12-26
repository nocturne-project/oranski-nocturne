/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { isJankenFinished, jankenWinningHand, publicChatMeta, rollDice } from '@/misc/chat-game.js';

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
