/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { prefer } from '@/preferences.js';

/**
 * 左ナビの「プレイリスト」を、全員の「ノクターンゲームズ」の下に置く一度きりの移行。
 *
 * 保存済みのメニューに無ければ noctuneGames の直下（無ければ末尾）に足す。
 * 前の既定の位置（clips の直下）のままの人も移す。自分で別の位置に置いた人はそのまま。
 * 足したことを playlistsNavAdded に残すので、利用者が外したあとは足し直さない。
 */
export function addPlaylistsToNavbarOnce(): void {
	// 失敗しても通常の起動を止めない。印も立てないので、次回の起動でもう一度試す。
	try {
		if (prefer.s.playlistsNavAdded) return;

		const menu = prefer.s.menu;
		const at = menu.indexOf('playlists');
		const atOldDefault = at > 0 && menu[at - 1] === 'clips';
		if (at < 0 || (atOldDefault && menu.includes('noctuneGames'))) {
			const next = menu.filter(x => x !== 'playlists');
			const games = next.indexOf('noctuneGames');
			next.splice(games >= 0 ? games + 1 : next.length, 0, 'playlists');
			prefer.commit('menu', next);
		}
		prefer.commit('playlistsNavAdded', true);
	} catch (err) {
		console.warn('failed to add playlists to the navbar', err);
	}
}
