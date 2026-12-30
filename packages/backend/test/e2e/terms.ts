/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { describe, beforeAll, test } from 'vitest';
import { api, castAsError, post, signup, simpleGet } from '../utils.js';
import type * as misskey from 'misskey-js';

describe('利用規約の再同意', () => {
	let root: misskey.entities.SignupResponse;
	let alice: misskey.entities.SignupResponse;
	let bot: misskey.entities.SignupResponse;
	let appToken: string;
	let note: misskey.entities.Note;

	beforeAll(async () => {
		root = await signup({ username: 'root' });
		alice = await signup({ username: 'alice' });
		bot = await signup({ username: 'bot' });
		note = await post(root, { text: 'hello' });
		appToken = (await api('miauth/gen-token', { session: null, permission: ['write:notes', 'write:account'] }, alice)).body.token;
	}, 1000 * 60 * 2);

	const blocked = (res: { status: number; body: unknown }) => {
		assert.strictEqual(res.status, 403);
		assert.strictEqual(castAsError(res.body as any).error.code, 'TERMS_CONSENT_REQUIRED');
	};

	test('版が無いうちは何も求めない', async () => {
		assert.strictEqual((await api('terms/current', {})).status, 204);
		assert.strictEqual((await api('terms/status', {}, alice)).body.pendingVersion, null);
		assert.strictEqual((await api('notes/create', { text: 'before' }, alice)).status, 200);
	});

	test('下書きを保存しただけでは公開されない', async () => {
		await api('admin/terms/save-draft', { termsBody: '## 総則\n本文', guidelineBody: '', summary: '最初の版' }, root);
		assert.strictEqual((await api('terms/current', {})).status, 204);
		assert.strictEqual((await api('notes/create', { text: 'draft' }, alice)).status, 200);
	});

	test('管理者でないと公開できない', async () => {
		assert.strictEqual((await api('admin/terms/publish', {}, alice)).status, 403);
	});

	test('除外を指定して公開すると、ほかの利用者の書き込みが止まる', async () => {
		assert.strictEqual((await api('admin/terms/exempt/add', { userId: bot.id }, root)).status, 204);
		assert.strictEqual((await api('admin/terms/publish', {}, root)).status, 204);

		assert.strictEqual((await api('terms/status', {}, alice)).body.pendingVersion, 1);
		blocked(await api('notes/create', { text: 'x' }, alice));
		blocked(await api('notes/reactions/create', { noteId: note.id, reaction: '👍' }, alice));
		blocked(await api('following/create', { userId: root.id }, alice));
		blocked(await api('i/update', { name: 'x' }, alice));
	});

	test('第三者アプリのトークンも止まり、代わりに同意はできない', async () => {
		blocked(await api('notes/create', { text: 'x' }, { token: appToken }));
		const res = await api('terms/consent', { version: 1 }, { token: appToken });
		assert.ok(res.status >= 400 && res.status < 500);
		assert.strictEqual(castAsError(res.body as any).error.code, 'ACCESS_DENIED');
	});

	test('読むこと・通知の既読・規約は止めない', async () => {
		assert.strictEqual((await api('i', {}, alice)).status, 200);
		assert.strictEqual((await api('notes/timeline', {}, alice)).status, 200);
		assert.strictEqual((await api('notes/show', { noteId: note.id }, alice)).status, 200);
		assert.strictEqual((await api('notifications/mark-all-as-read', {}, alice)).status, 204);
		assert.strictEqual((await api('terms/show', { version: 1 }, alice)).status, 200);
	});

	test('除外したアカウントは止まらない', async () => {
		assert.strictEqual((await api('notes/create', { text: 'bot' }, bot)).status, 200);
	});

	test('公開後に登録した人は同意を求めない', async () => {
		const carol = await signup({ username: 'carol' });
		assert.strictEqual((await api('notes/create', { text: 'new' }, carol)).status, 200);
	});

	test('違う版には同意できず、今の版に同意すると解ける', async () => {
		assert.strictEqual((await api('terms/consent', { version: 2 }, alice)).status, 400);
		assert.strictEqual((await api('terms/consent', { version: 1 }, alice)).status, 204);
		assert.strictEqual((await api('notes/create', { text: 'agreed' }, alice)).status, 200);
		assert.ok((await api('terms/history', {}, alice)).body[0].agreedAt);
	});

	test('次の版を公開すると再び求め、差分が出る。同意せず退会できる', async () => {
		await api('admin/terms/save-draft', { termsBody: '## 総則\n本文\n追加の文', guidelineBody: '', summary: '1 文を足しました' }, root);
		assert.strictEqual((await api('admin/terms/publish', {}, root)).status, 204);
		const status = (await api('terms/status', {}, alice)).body;
		assert.deepStrictEqual([status.pendingVersion, status.previousVersion, status.added], [2, 1, 1]);
		blocked(await api('notes/create', { text: 'x' }, alice));
		assert.strictEqual((await api('terms/diff', { from: 1, to: 2 })).body.hunks.length, 1);
		assert.strictEqual((await api('i/delete-account', { password: 'test' }, alice)).status, 204);
	});

	test('利用規約の URL は /terms。以前の /term は転送する', async () => {
		assert.match((await api('meta', { detail: false })).body.tosUrl!, /\/terms$/);
		for (const [from, to] of [['/term', '/terms'], ['/term/diff?from=1&to=2', '/terms/diff?from=1&to=2'], ['/term/v/1', '/terms/v/1']]) {
			const res = await simpleGet(from, 'text/html');
			assert.deepStrictEqual([res.status, res.location], [301, to]);
		}
	});
});
