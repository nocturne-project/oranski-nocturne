/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';

// チャットプロフィールの編集画面の未保存の値(変えた項目だけ)。見え方の確認にだけ使い、保存はしない
export const chatProfileDraft = ref<{
	bio?: string;
	status?: string;
	coverFileId?: string | null;
	coverUrl?: string | null;
}>({});
