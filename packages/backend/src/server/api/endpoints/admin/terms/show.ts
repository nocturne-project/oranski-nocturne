/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TermsService } from '@/core/TermsService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { packVersion, versionSchema } from '../../../terms-api.js';

export const meta = {
	tags: ['admin'],
	requireCredential: true,
	requireAdmin: true,
	kind: 'read:admin:meta',
	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			current: { ...versionSchema, nullable: true },
			draft: { ...versionSchema, nullable: true },
			exemptUsers: {
				type: 'array',
				optional: false, nullable: false,
				items: { type: 'object', optional: false, nullable: false, ref: 'UserLite' },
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
	constructor(
		termsService: TermsService,
		userEntityService: UserEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const current = await termsService.current();
			const draft = await termsService.draft();
			const exempt = await termsService.exemptUsers();

			return {
				current: current ? packVersion(current) : null,
				draft: draft ? packVersion(draft) : null,
				exemptUsers: await userEntityService.packMany(exempt.map(x => x.userId), me),
			};
		});
	}
}
