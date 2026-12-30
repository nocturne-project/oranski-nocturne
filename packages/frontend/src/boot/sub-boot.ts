/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createApp, defineAsyncComponent } from 'vue';
import { common } from './common.js';
import { emojiPicker } from '@/utility/emoji-picker.js';
import { watchTermsConsent } from '@/utility/terms-consent.js';
import { $i } from '@/i.js';
import UiMinimum from '@/ui/minimum.vue';

export async function subBoot() {
	const { isClientUpdated } = await common(async () => createApp(UiMinimum));

	emojiPicker.init();

	// 共有などの画面でも、操作を断られたら再同意の画面を出す
	if ($i) watchTermsConsent();
}
