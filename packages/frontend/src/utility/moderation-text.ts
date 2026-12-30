/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';

/** モデレーションノート・凍結理由の入力欄に出す警告。問題がなければ null */
export function moderationTextError(text: string): string | null {
	const problem = Misskey.findModerationTextProblem(text);
	return problem == null ? null : i18n.ts._moderationText[problem];
}
