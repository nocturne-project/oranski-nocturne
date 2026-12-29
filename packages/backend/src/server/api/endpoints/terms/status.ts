/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';

export const meta = {
	tags: ['account'],
	requireCredential: true,
	kind: 'read:account',
	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			/** 同意していない版。同意が要らなければ null */
			pendingVersion: { type: 'integer', optional: false, nullable: true },
			publishedAt: { type: 'string', format: 'date-time', optional: false, nullable: true },
			summary: { type: 'string', optional: false, nullable: false },
			previousVersion: { type: 'integer', optional: false, nullable: true },
			added: { type: 'integer', optional: false, nullable: false },
			changed: { type: 'integer', optional: false, nullable: false },
			removed: { type: 'integer', optional: false, nullable: false },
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
			const pending = await termsService.pendingFor(me, true);
			if (pending == null) {
				return { pendingVersion: null, publishedAt: null, summary: '', previousVersion: null, added: 0, changed: 0, removed: 0 };
			}

			// 最後に同意した版(無ければ直前の版)からの違いを見せる
			const versions = await termsService.published();
			const consents = await termsService.consentsOf(me.id);
			const older = versions.filter(v => v.version < pending.version);
			const previous = older.find(v => consents.has(v.version)) ?? older[0];

			return {
				pendingVersion: pending.version,
				publishedAt: pending.publishedAt!.toISOString(),
				summary: pending.summary,
				previousVersion: previous?.version ?? null,
				...await termsService.stats(pending, previous),
			};
		});
	}
}
