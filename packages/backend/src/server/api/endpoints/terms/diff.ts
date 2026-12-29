/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { diffSchema, termsErrors, toTermsApiError } from '../../terms-api.js';

export const meta = {
	tags: ['meta'],
	requireCredential: false,
	errors: { noSuchVersion: termsErrors.noSuchVersion },
	res: diffSchema,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		from: { type: 'integer', minimum: 1 },
		to: { type: 'integer', minimum: 1 },
	},
	required: ['from', 'to'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async (ps) => {
			const [from, to] = await Promise.all([termsService.getPublished(ps.from), termsService.getPublished(ps.to)])
				.catch(e => { throw toTermsApiError(e); });
			return termsService.diff(from, to);
		});
	}
}
