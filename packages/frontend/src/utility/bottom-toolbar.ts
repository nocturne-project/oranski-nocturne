/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 下部ツールバーに並べる項目。'menu'・'home'・'widgets' は専用の動き、ほかは navbarItemDef のキー。
// 保存先は store.s.bottomToolbar(端末ごと)。投稿ボタンは右端に固定で、この一覧に含めない

import { unref } from 'vue';
import { i18n } from '@/i18n.js';
import { navbarItemDef } from '@/navbar.js';
import { mainRouter } from '@/router.js';

export const BOTTOM_TOOLBAR_MAX = 5;

const special: Record<string, { title: string; icon: string }> = {
	menu: { title: i18n.ts.menu, icon: 'ti ti-menu-2' },
	home: { title: i18n.ts.home, icon: 'ti ti-home' },
	widgets: { title: i18n.ts.widgets, icon: 'ti ti-apps' },
};

function def(id: string) {
	return Object.hasOwn(navbarItemDef, id) ? navbarItemDef[id] : null;
}

// 操作として定義されていても、ページを開く項目
const pageActions = ['noctuneGames'];

// 画面を持つ項目だけ(再読み込みなどの操作だけの項目は出さない)
function isKnown(id: string): boolean {
	return Object.hasOwn(special, id) || def(id)?.to != null || (pageActions.includes(id) && def(id) != null);
}

export function isBottomToolbarItemAvailable(id: string): boolean {
	return Object.hasOwn(special, id) || (isKnown(id) && unref(def(id)!.show) !== false);
}

export function normalizeBottomToolbar(value: unknown, fallback: string[]): string[] {
	const source = Array.isArray(value) ? value : fallback;
	const list = [...new Set(source.filter((x): x is string => typeof x === 'string' && isKnown(x)))];
	if (!list.includes('menu')) list.unshift('menu');
	// 多すぎるときは後ろから落とす。メニューは残す
	while (list.length > BOTTOM_TOOLBAR_MAX) list.splice(list.findLastIndex(x => x !== 'menu'), 1);
	return list;
}

export function bottomToolbarCandidates(current: string[]): string[] {
	return [...new Set([...Object.keys(special), ...Object.keys(navbarItemDef)])]
		.filter(id => !current.includes(id) && isBottomToolbarItemAvailable(id));
}

export function bottomToolbarItemInfo(id: string): { title: string; icon: string } {
	if (Object.hasOwn(special, id)) return special[id];
	const d = def(id)!;
	// チャットの読み上げ名は、これまでのボタンと同じにする
	return { title: id === 'chat' ? 'チャット' : d.title, icon: d.icon };
}

export function openBottomToolbarPage(id: string): void {
	if (id === 'home') mainRouter.push('/');
	else if (def(id)?.to != null) mainRouter.pushByPath(def(id)!.to!);
	else if (pageActions.includes(id)) def(id)?.action?.(new PointerEvent('click'));
}
