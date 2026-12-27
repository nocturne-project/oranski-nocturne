/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { chatNotificationContent } from '@@/js/chat-notification.js';

describe('chatNotificationContent', () => {
	const message = { fromUserId: 'u1', fromUser: { username: 'koharu', name: null }, text: 'やあ' };

	test('1 対 1 は相手の名前と本文', () => {
		expect(chatNotificationContent(message)).toMatchObject({ title: 'koharu', body: 'やあ', tag: 'chat:user:u1' });
	});

	test('ルームはルーム名も出し、本文が無ければ null を出さない', () => {
		expect(chatNotificationContent({ ...message, text: null, file: {}, toRoomId: 'r1', toRoom: { name: '会' } }))
			.toMatchObject({ title: '会: koharu', body: 'ファイル', tag: 'chat:room:r1' });
	});

	test('内緒の会話は本文を載せない', () => {
		expect(chatNotificationContent({ ...message, meta: { secret: true } }).body).toBe('内緒の会話の新しいメッセージ');
	});
});
