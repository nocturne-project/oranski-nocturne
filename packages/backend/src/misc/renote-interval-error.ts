/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { IdentifiableError } from '@/misc/identifiable-error.js';

/** ロールの「リノートの間隔」に当たった(429 相当) */
export class RenoteIntervalError extends IdentifiableError {
	public static readonly ID = '4f0a0a0e-9c43-4b2b-8f55-6d7b2f9d1c31';

	constructor(public readonly retryAfterSeconds: number) {
		super(RenoteIntervalError.ID, 'Renote interval limit exceeded');
	}
}
