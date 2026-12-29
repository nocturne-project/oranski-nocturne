/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as assert from 'assert';
import { describe, test } from 'vitest';
import { isBlockedWithoutConsent } from '@/misc/terms-gate.js';
import { diffTerms, draftSummary } from '@/misc/terms-diff.js';

describe('isBlockedWithoutConsent', () => {
	const write = { kind: 'write:notes', requireCredential: true };

	test('書き込みは止める', () => {
		for (const name of ['notes/create', 'notes/reactions/create', 'drive/files/create', 'following/create', 'chat/messages/create-to-user', 'i/update']) {
			assert.strictEqual(isBlockedWithoutConsent(name, write), true, name);
		}
		assert.strictEqual(isBlockedWithoutConsent('i/move', { requireCredential: true }), true);
	});

	test('読み取り・ログイン・退会・同意・管理は止めない', () => {
		assert.strictEqual(isBlockedWithoutConsent('notes/timeline', { kind: 'read:account', requireCredential: true }), false);
		assert.strictEqual(isBlockedWithoutConsent('notes/show', {}), false);
		assert.strictEqual(isBlockedWithoutConsent('i', { kind: 'read:account', requireCredential: true }), false);
		for (const name of ['i/delete-account', 'i/revoke-token', 'terms/consent', 'admin/suspend-user', 'sw/register', 'users/report-abuse', 'notes/delete']) {
			assert.strictEqual(isBlockedWithoutConsent(name, write), false, name);
		}
	});
});

describe('diffTerms', () => {
	test('書式だけの違いは差分にしない', () => {
		const before = { termsBody: '$[x2 ■ 総則]\n・守ること', guidelineBody: '' };
		const after = { termsBody: '## ■ 総則\n\n1. 守ること', guidelineBody: '' };
		assert.strictEqual(diffTerms(before, after).hunks.length, 0);
	});

	test('追加・変更・削除を数える', () => {
		const d = diffTerms(
			{ termsBody: '## 総則\nA\nB\nC\n## 投稿\nD', guidelineBody: 'X' },
			{ termsBody: '## 総則\nA\nB2\nC\nC2\n## 投稿\nD', guidelineBody: '' },
		);
		assert.deepStrictEqual([d.added, d.changed, d.removed], [1, 1, 1]);
		assert.strictEqual(d.hunks[0].heading, '総則');
		assert.ok(draftSummary(d).includes('「総則」の内容を変更しました'));
	});
});
