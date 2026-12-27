/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { misskeyApi } from '@/utility/misskey-api.js';
import { updateCurrentAccountPartial } from '@/accounts.js';

let timer: number | null = null;

/** 読んだあとに、下のバー・サイドのチャットアイコンの未読の印をサーバーの状態に合わせる */
export function refreshChatUnread(): void {
	if (timer != null) window.clearTimeout(timer);
	// 既読の API が反映されるのを待ってから聞く
	timer = window.setTimeout(async () => {
		timer = null;
		// 画面の移動で通信が切れても、次に開いたときに合わせ直せるので黙って捨てる
		const me = await misskeyApi('i').catch(() => null);
		if (me) updateCurrentAccountPartial({ hasUnreadChatMessages: me.hasUnreadChatMessages });
	}, 1000);
}
