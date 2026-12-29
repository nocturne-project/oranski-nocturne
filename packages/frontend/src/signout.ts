/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { apiUrl, host } from '@@/js/config.js';
import { cloudBackup } from '@/preferences/utility.js';
import { store } from '@/store.js';
import { waiting } from '@/os.js';
import { unisonReload } from '@/utility/unison-reload.js';
import { clear } from '@/utility/idb-proxy.js';
import { $i } from '@/i.js';
import { encodePushSubscriptionKey } from '@/utility/encode-push-subscription-key.js';
import { login, removeAccount } from '@/accounts.js';

/**
 * このブラウザに残る、今のアカウント以外のログイン済みアカウントのトークン
 */
export function getOtherAccountTokens(): string[] {
	if (!$i) return [];
	const currentKey = `${host}/${$i.id}`;
	return Object.entries(store.s.accountTokens)
		.filter(([key]) => key !== currentKey)
		.map(([, token]) => token);
}

function getPushSubscriptionBody(push: PushSubscription) {
	return {
		endpoint: push.endpoint,
		auth: encodePushSubscriptionKey(push.getKey('auth')),
		publickey: encodePushSubscriptionKey(push.getKey('p256dh')),
	};
}

/**
 * 今のアカウントだけをこのブラウザから外し、残りのアカウントに切り替える。
 * 切り替え先が 1 つも使えなければ false を返す。
 */
async function signoutCurrentOnly(tokens: string[]): Promise<boolean> {
	if (!$i) return false;
	const { id, token } = $i;

	try {
		if (navigator.serviceWorker.controller) {
			const registration = await navigator.serviceWorker.ready;
			const push = await registration.pushManager.getSubscription();
			if (push) {
				// トークンを付けると、このアカウントの登録だけが消える
				await window.fetch(`${apiUrl}/sw/unregister`, {
					method: 'POST',
					body: JSON.stringify({ i: token, ...getPushSubscriptionBody(push) }),
					headers: {
						'Content-Type': 'application/json',
					},
				});
			}
		}
	} catch {
		// nothing
	}

	await removeAccount(host, id);
	await store.clearAccountData();

	for (const nextToken of tokens) {
		try {
			await login(nextToken);
			return true;
		} catch {
			// 使えないトークンは飛ばす
		}
	}

	return false;
}

/**
 * ログアウトする。ほかのアカウントがあれば今のアカウントだけを外す。
 * `all` を指定すると、このブラウザのすべてのアカウントからログアウトする。
 */
export async function signout(options: { all?: boolean } = {}) {
	if (!$i) return;

	waiting();

	const otherTokens = getOtherAccountTokens();
	if (!options.all && otherTokens.length > 0 && await signoutCurrentOnly(otherTokens)) return;

	if (store.s.enablePreferencesAutoCloudBackup) {
		await cloudBackup();
	}

	localStorage.clear();

	const idbAbortController = new AbortController();
	const timeout = window.setTimeout(() => idbAbortController.abort(), 5000);

	const idbPromises = ['MisskeyClient'].map((name, i, arr) => new Promise<void>((res, rej) => {
		const delidb = indexedDB.deleteDatabase(name);
		delidb.onsuccess = () => res();
		delidb.onerror = e => rej(e);
		delidb.onblocked = () => idbAbortController.signal.aborted && rej(new Error('Operation aborted'));
	}));

	try {
		await Promise.race([
			Promise.all([
				...idbPromises,
				// idb keyval-storeはidb-keyvalライブラリによる別管理
				clear(),
			]),
			new Promise((_, rej) => idbAbortController.signal.addEventListener('abort', () => rej(new Error('Operation timed out')))),
		]);
	} catch {
		// nothing
	} finally {
		window.clearTimeout(timeout);
	}

	//#region Remove service worker registration
	try {
		if (navigator.serviceWorker.controller) {
			const registration = await navigator.serviceWorker.ready;
			const push = await registration.pushManager.getSubscription();
			if (push) {
				// Service Workerごと登録解除するので、この購読に紐づく全アカウントの登録を解除する
				await window.fetch(`${apiUrl}/sw/unregister`, {
					method: 'POST',
					body: JSON.stringify(getPushSubscriptionBody(push)),
					headers: {
						'Content-Type': 'application/json',
					},
				});
			}
		}

		await navigator.serviceWorker.getRegistrations()
			.then(registrations => {
				return Promise.all(registrations.map(registration => registration.unregister()));
			});
	} catch {
		// nothing
	}
	//#endregion

	unisonReload('/');
}
