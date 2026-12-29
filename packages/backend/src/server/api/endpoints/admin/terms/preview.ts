/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { diffTerms, draftSummary } from '@/misc/terms-diff.js';
import { diffSchema } from '../../../terms-api.js';

export const meta = {
	tags: ['admin'],
	requireCredential: true,
	requireAdmin: true,
	kind: 'read:admin:meta',
	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			diff: diffSchema,
			summaryDraft: { type: 'string', optional: false, nullable: false },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		termsBody: { type: 'string', maxLength: 100000 },
		guidelineBody: { type: 'string', maxLength: 100000 },
	},
	required: ['termsBody', 'guidelineBody'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async (ps) => {
			const current = await termsService.current();
			const diff = diffTerms(current ?? { termsBody: '', guidelineBody: '' }, ps);
			return { diff, summaryDraft: draftSummary(diff) };
		});
	}
}
