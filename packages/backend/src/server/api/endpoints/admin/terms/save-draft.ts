/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { packVersion, versionSchema } from '../../../terms-api.js';

export const meta = {
	tags: ['admin'],
	requireCredential: true,
	requireAdmin: true,
	secure: true,
	kind: 'write:admin:meta',
	res: versionSchema,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		termsBody: { type: 'string', maxLength: 100000 },
		guidelineBody: { type: 'string', maxLength: 100000 },
		summary: { type: 'string', maxLength: 5000 },
	},
	required: ['termsBody', 'guidelineBody', 'summary'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async (ps) => {
			return packVersion(await termsService.saveDraft(ps));
		});
	}
}
