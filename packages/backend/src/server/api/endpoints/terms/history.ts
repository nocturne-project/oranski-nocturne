/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';

export const meta = {
	tags: ['meta'],
	requireCredential: false,
	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			properties: {
				version: { type: 'integer', optional: false, nullable: false },
				publishedAt: { type: 'string', format: 'date-time', optional: false, nullable: false },
				summary: { type: 'string', optional: false, nullable: false },
				added: { type: 'integer', optional: false, nullable: false },
				changed: { type: 'integer', optional: false, nullable: false },
				removed: { type: 'integer', optional: false, nullable: false },
				agreedAt: { type: 'string', format: 'date-time', optional: false, nullable: true },
			},
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(termsService: TermsService) {
		super(meta, paramDef, async (ps, me) => {
			const versions = await termsService.published();
			const consents = me ? await termsService.consentsOf(me.id) : new Map<number, Date>();

			return await Promise.all(versions.map(async (v, i) => ({
				version: v.version,
				publishedAt: v.publishedAt!.toISOString(),
				summary: v.summary,
				...await termsService.stats(v, versions[i + 1]),
				agreedAt: consents.get(v.version)?.toISOString() ?? null,
			})));
		});
	}
}
