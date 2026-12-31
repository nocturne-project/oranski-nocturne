/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// デプロイの入れ替え中や、開いたままの古い画面で /vite の CSS・JS が読めないと、装飾の無い画面になる。
// 読み込みの失敗を拾って読み直す(10 分に 3 回まで。間隔を空けて、入れ替えが終わるのを待つ)。
// 404 は CDN とブラウザに数時間残ることがあるので、読み直す前に失敗した資産をキャッシュを使わず取り直す。
// CSS の link より前に置くこと。
export const assetReloadScript = `(() => {
	const KEY = 'ncAssetReload';
	const DELAYS = [1000, 30000, 90000];
	const failed = new Set();
	let scheduled = false;
	const refresh = () => Promise.race([
		Promise.allSettled([...failed].map((url) => fetch(url, { cache: 'reload' }))),
		new Promise((resolve) => setTimeout(resolve, 5000)),
	]);
	const reload = (url) => {
		if (typeof url === 'string') failed.add(url);
		if (scheduled || navigator.onLine === false) return;
		try {
			let s = JSON.parse(sessionStorage.getItem(KEY));
			if (s == null || Date.now() - s.t > 600000) s = { n: 0, t: Date.now() };
			if (s.n >= DELAYS.length) return;
			sessionStorage.setItem(KEY, JSON.stringify({ n: s.n + 1, t: s.t }));
			scheduled = true;
			setTimeout(() => refresh().then(() => location.reload()), DELAYS[s.n]);
		} catch (e) {
			// 回数を覚えられないときは読み直さない(繰り返さないため)
			console.error(e);
		}
	};
	window.ncReloadForMissingAsset = reload;
	addEventListener('error', (ev) => {
		const el = ev.target;
		const url = el == null ? null : el.tagName === 'LINK' && el.rel !== 'prefetch' ? el.href : el.tagName === 'SCRIPT' ? el.src : null;
		if (url && new URL(url, location.href).pathname.startsWith('/vite/')) reload(url);
	}, true);
	addEventListener('vite:preloadError', (ev) => {
		reload(String(ev.payload).match(/\\/vite\\/[^\\s"']+/)?.[0]);
	});
})();`;
