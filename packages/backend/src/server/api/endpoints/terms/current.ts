/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { packVersion, versionSchema } from '../../terms-api.js';

export const meta = {
	tags: ['meta'],
	requireCredential: false,
	res: { ...versionSchema, nullable: true },
} as const;

export const paramDef = {
	type: 'object',
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async () => {
			const current = await termsService.current();
			return current ? packVersion(current) : null;
		});
	}
}
