/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { packVersion, termsErrors, toTermsApiError, versionSchema } from '../../terms-api.js';

export const meta = {
	tags: ['meta'],
	requireCredential: false,
	errors: { noSuchVersion: termsErrors.noSuchVersion },
	res: versionSchema,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		version: { type: 'integer', minimum: 1 },
	},
	required: ['version'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async (ps) => {
			return packVersion(await termsService.getPublished(ps.version).catch(e => { throw toTermsApiError(e); }));
		});
	}
}
