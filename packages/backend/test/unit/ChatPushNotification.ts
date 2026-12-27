/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { truncateBody } from '@/core/PushNotificationService.js';

describe('チャットのプッシュ通知', () => {
	const message = { id: 'a', text: 'ないしょの話', fileId: 'f', file: { id: 'f' }, fromUserId: 'u', meta: {} };

	test('内緒の会話は本文とファイルを載せない', () => {
		const body = truncateBody('newChatMessage', { ...message, meta: { secret: true } } as never);
		expect(JSON.stringify(body)).not.toContain('ないしょの話');
		expect(body).toMatchObject({ text: null, fileId: null, file: null, fromUserId: 'u' });
	});

	test('ふつうの会話はそのまま', () => {
		expect(truncateBody('newChatMessage', message as never)).toEqual(message);
	});
});
