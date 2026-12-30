/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import push from 'web-push';
import { PushNotificationService, truncateBody } from '@/core/PushNotificationService.js';

vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification: vi.fn(async () => {}) } }));

describe('チャットのプッシュ通知', () => {
	const message = {
		id: 'a', text: 'ないしょの話', fileId: 'f', file: { id: 'f', url: 'https://example.com/f' }, fromUserId: 'u', toUserId: 'me', meta: {},
		fromUser: { id: 'u', name: 'こはる', username: 'koharu', avatarUrl: null, emojis: {} },
		reactions: [],
	};

	test('内緒の会話は本文とファイルを載せない', () => {
		const body = truncateBody('newChatMessage', { ...message, meta: { secret: true } } as never);
		expect(JSON.stringify(body)).not.toContain('ないしょの話');
		expect(body).toMatchObject({ text: null, file: null, fromUserId: 'u' });
	});

	test('長い本文は切り詰め、通知に要る項目だけを送る', () => {
		const body = truncateBody('newChatMessage', { ...message, text: 'あ'.repeat(5000) } as never);
		expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(2000);
		expect(body).not.toHaveProperty('reactions');
	});

	test('購読している端末へ送る', async () => {
		const service = new PushNotificationService(
			{ url: 'https://example.com' } as never,
			{ enableServiceWorker: true, swPublicKey: 'pub', swPrivateKey: 'priv' } as never,
			{} as never, {} as never,
			{ getAgentForHttps: () => undefined } as never,
		);
		Object.assign(service, { subscriptionsCache: { fetch: async () => [{ endpoint: 'https://push.example.com/x', auth: 'a', publickey: 'p' }] } });

		await service.pushNotification('me', 'newChatMessage', message as never);

		expect(push.sendNotification).toHaveBeenCalledTimes(1);
		const [subscription, payload] = vi.mocked(push.sendNotification).mock.calls[0];
		expect(subscription.endpoint).toBe('https://push.example.com/x');
		expect(JSON.parse(payload as string)).toMatchObject({ type: 'newChatMessage', userId: 'me', body: { fromUserId: 'u', text: 'ないしょの話' } });
	});
});

describe('返信したメッセージのプッシュ通知', () => {
	test('引用の中身は通知に載せない', () => {
		const body = truncateBody('newChatMessage', {
			id: 'a', text: 'わかった', fromUserId: 'u', toUserId: 'me', fromUser: { id: 'u', username: 'koharu' },
			meta: { replyId: 't', reply: { id: 't', deleted: false, name: 'こはる', text: '引用元の本文' } },
		} as never);
		expect(JSON.stringify(body)).not.toContain('引用元の本文');
	});
});
