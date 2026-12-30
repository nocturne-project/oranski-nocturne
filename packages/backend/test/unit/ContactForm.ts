/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as assert from 'assert';
import { describe, test } from 'vitest';
import * as mfm from 'mfm-js';
import { formatContactText, isBlankContactBody, parseChatRoomUrl, toPlainMfm } from '@/misc/contact-form.js';

describe('contact form', () => {
	test('空白や見えない文字だけの本文は空とみなす', () => {
		for (const text of ['', '   \n\t', '　', '\u200b\u200d\ufeff', '\u3164\u115f', '\u2800', '\u202e']) {
			assert.strictEqual(isBlankContactBody(text), true, JSON.stringify(text));
		}
		for (const text of ['a', ' あ ', '\u200b。', '🙂']) {
			assert.strictEqual(isBlankContactBody(text), false, JSON.stringify(text));
		}
	});

	test('このサーバーのチャットルームの URL だけを受け付ける', () => {
		const server = 'https://example.tld';
		assert.strictEqual(parseChatRoomUrl('https://example.tld/chat/room/abc123', server), 'abc123');
		assert.strictEqual(parseChatRoomUrl('https://example.tld/chat/room/abc123/', server), 'abc123');
		assert.strictEqual(parseChatRoomUrl('https://other.tld/chat/room/abc123', server), null);
		assert.strictEqual(parseChatRoomUrl('https://example.tld/chat/user/abc123', server), null);
		assert.strictEqual(parseChatRoomUrl('abc123', server), null);
	});

	test('投稿はメンション・URL・ハッシュタグとして解釈されない', () => {
		const text = formatContactText({
			body: '@admin https://example.com/x #tag </plain> @admin https://example.com/y </PLAIN> :emoji: $[x2 a]',
			email: null,
			user: { id: 'abc', username: 'alice' },
		});
		const nodes = mfm.parse(toPlainMfm(text));
		const types = new Set<string>();
		mfm.inspect(nodes, node => { types.add(node.type); });
		assert.deepStrictEqual([...types].sort(), ['plain', 'text']);
	});
});
