/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// トークの中で遊ぶもの(サイコロ・じゃんけん・ルーレット・アンケート)の meta。
// 乱数はサーバーだけが使い、じゃんけんの手は結果が出るまで他の人に返さない。

import { randomInt } from 'node:crypto';

export const DICE_FACES = [6, 20, 100] as const;
export const DICE_MAX_COUNT = 3;
export const JANKEN_SECONDS = 30;
export const ROULETTE_MAX_ITEMS = 12;
export const POLL_MAX_CHOICES = 6;
export const POLL_DURATIONS = { '1h': 60 * 60 * 1000, '1d': 24 * 60 * 60 * 1000, none: null } as const;

export type ChatMeta =
	| { type: 'stamp'; emoji: string }
	| { type: 'dice'; faces: number; values: number[] }
	| { type: 'janken'; closesAt: string; participants: string[]; choices: Record<string, number> }
	| { type: 'roulette'; items: string[]; winner: number }
	| { type: 'poll'; question: string; options: string[]; closesAt: string | null; choices: Record<string, number> };

export function rollDice(count: number, faces: number, rand: (max: number) => number = randomInt): number[] {
	return Array.from({ length: count }, () => rand(faces) + 1);
}

export function isJankenFinished(meta: Extract<ChatMeta, { type: 'janken' }>, now = Date.now()): boolean {
	return now >= Date.parse(meta.closesAt) || meta.participants.every(id => meta.choices[id] != null);
}

/** 0=グー 1=チョキ 2=パー。勝った手を返す(あいこ・誰も出していないときは null) */
export function jankenWinningHand(choices: Record<string, number>): number | null {
	const hands = new Set(Object.values(choices));
	if (hands.size !== 2) return null;
	const [a, b] = [...hands];
	return (a + 1) % 3 === b ? a : b;
}

export function isPollClosed(meta: Extract<ChatMeta, { type: 'poll' }>, now = Date.now()): boolean {
	return meta.closesAt != null && now >= Date.parse(meta.closesAt);
}

/** クライアントに返す形にする。me が分からないとき(配信)は自分の選択も含めない */
export function publicChatMeta(meta: Record<string, any> | null | undefined, meId?: string | null, now = Date.now()): Record<string, any> | null {
	if (meta == null) return null;

	if (meta.type === 'janken') {
		const m = meta as Extract<ChatMeta, { type: 'janken' }>;
		const finished = isJankenFinished(m, now);
		return {
			type: 'janken',
			closesAt: m.closesAt,
			participantCount: m.participants.length,
			chosenUserIds: Object.keys(m.choices),
			finished,
			myChoice: meId != null ? (m.choices[meId] ?? null) : null,
			...(finished ? { choices: m.choices, winningHand: jankenWinningHand(m.choices) } : {}),
		};
	}

	if (meta.type === 'poll') {
		const m = meta as Extract<ChatMeta, { type: 'poll' }>;
		const counts = m.options.map((_, i) => Object.values(m.choices).filter(c => c === i).length);
		return {
			type: 'poll',
			question: m.question,
			options: m.options,
			closesAt: m.closesAt,
			closed: isPollClosed(m, now),
			counts,
			total: Object.keys(m.choices).length,
			myChoice: meId != null ? (m.choices[meId] ?? null) : null,
		};
	}

	return meta;
}
