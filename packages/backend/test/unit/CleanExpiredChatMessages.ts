/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { FindOperator } from 'typeorm';
import { CleanExpiredChatMessagesProcessorService } from '@/queue/processors/CleanExpiredChatMessagesProcessorService.js';

describe('CleanExpiredChatMessagesProcessorService', () => {
	// 内緒の会話のメッセージだけが expiresAt を持つ。通常のメッセージ(null)は条件に当たらない
	test('期限が過ぎた行だけを消す', async () => {
		const del = vi.fn().mockResolvedValue({ affected: 2 });
		const logger = { info: vi.fn(), succ: vi.fn() };
		const service = new CleanExpiredChatMessagesProcessorService(
			{ delete: del } as any,
			{ logger: { createSubLogger: () => logger } } as any,
		);

		const before = Date.now();
		expect(await service.process({} as any)).toEqual({ deletedCount: 2 });

		expect(del).toHaveBeenCalledTimes(1);
		const where = del.mock.calls[0][0];
		expect(Object.keys(where)).toEqual(['expiresAt']);
		const op = where.expiresAt as FindOperator<Date>;
		expect(op.type).toBe('lessThan');
		expect(op.value.getTime()).toBeGreaterThanOrEqual(before);
		expect(op.value.getTime()).toBeLessThanOrEqual(Date.now());
	});
});
