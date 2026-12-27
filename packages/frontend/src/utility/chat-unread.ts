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
		const me = await misskeyApi('i');
		updateCurrentAccountPartial({ hasUnreadChatMessages: me.hasUnreadChatMessages });
	}, 1000);
}
