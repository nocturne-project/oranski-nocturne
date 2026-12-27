/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { rouletteIndexAtPointer, rouletteLabel, rouletteRotation } from '@@/js/chat-roulette.js';

describe('chat-roulette', () => {
	test('どの項目数・当たりでも、針は当たりの区画を指す', () => {
		for (let count = 2; count <= 20; count++) {
			for (let winner = 0; winner < count; winner++) {
				expect(rouletteIndexAtPointer(count, rouletteRotation(count, winner))).toBe(winner);
			}
		}
	});

	test('長い名前は切り詰める(絵文字を割らない)', () => {
		expect(rouletteLabel('ラーメン')).toBe('ラーメン');
		expect(rouletteLabel('🍜🍛🍣🍕🍔🍟🌭')).toBe('🍜🍛🍣🍕🍔…');
	});
});
