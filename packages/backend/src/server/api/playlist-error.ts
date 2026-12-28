/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ApiError } from '@/server/api/error.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';

/** PlaylistService の失敗を、その API が宣言しているエラーに置き換える */
export function toPlaylistApiError(e: unknown, errors: Record<string, ConstructorParameters<typeof ApiError>[0] & { id: string }>): unknown {
	if (!(e instanceof IdentifiableError)) return e;
	const found = Object.values(errors).find(x => x.id === e.id);
	return found ? new ApiError(found) : e;
}
