/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ApiError } from '@/server/api/error.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';
import { termsErrorIds } from '@/core/TermsService.js';

export const termsErrors = {
	noSuchVersion: { message: 'No such version.', code: 'NO_SUCH_VERSION', id: termsErrorIds.noSuchVersion },
	noDraft: { message: 'No draft to publish.', code: 'NO_DRAFT', id: termsErrorIds.noDraft },
	notCurrent: { message: 'This version is not the one to agree to.', code: 'NOT_CURRENT_VERSION', id: termsErrorIds.notCurrent },
	noSuchUser: { message: 'No such local user.', code: 'NO_SUCH_USER', id: termsErrorIds.noSuchUser },
} as const;

export function toTermsApiError(e: unknown): unknown {
	if (!(e instanceof IdentifiableError)) return e;
	const found = Object.values(termsErrors).find(x => x.id === e.id);
	return found ? new ApiError(found) : e;
}

export const versionSchema = {
	type: 'object',
	optional: false, nullable: false,
	properties: {
		version: { type: 'integer', optional: false, nullable: false },
		publishedAt: { type: 'string', format: 'date-time', optional: false, nullable: true },
		termsBody: { type: 'string', optional: false, nullable: false },
		guidelineBody: { type: 'string', optional: false, nullable: false },
		summary: { type: 'string', optional: false, nullable: false },
	},
} as const;

const count = { type: 'integer', optional: false, nullable: false } as const;
const lines = { type: 'array', optional: false, nullable: false, items: { type: 'string', optional: false, nullable: false } } as const;

export const diffSchema = {
	type: 'object',
	optional: false, nullable: false,
	properties: {
		added: count,
		changed: count,
		removed: count,
		hunks: {
			type: 'array',
			optional: false, nullable: false,
			items: {
				type: 'object',
				optional: false, nullable: false,
				properties: {
					part: { type: 'string', optional: false, nullable: false, enum: ['terms', 'guideline'] },
					heading: { type: 'string', optional: false, nullable: true },
					kind: { type: 'string', optional: false, nullable: false, enum: ['added', 'changed', 'removed'] },
					before: lines,
					after: lines,
				},
			},
		},
	},
} as const;

export function packVersion(v: { version: number; publishedAt: Date | null; termsBody: string; guidelineBody: string; summary: string }) {
	return {
		version: v.version,
		publishedAt: v.publishedAt?.toISOString() ?? null,
		termsBody: v.termsBody,
		guidelineBody: v.guidelineBody,
		summary: v.summary,
	};
}
