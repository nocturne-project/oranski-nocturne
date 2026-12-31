/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { RecapService } from '@/core/RecapService.js';

export const meta = {
	tags: ['recap'],

	requireCredential: true,
	kind: 'write:account',
	prohibitMoved: true,

	limit: {
		duration: ms('1min'),
		max: 10,
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		numbers: { type: 'boolean' },
		notes: { type: 'boolean' },
		names: { type: 'boolean' },
	},
	required: ['numbers', 'notes', 'names'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		recapService: RecapService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const share = await recapService.saveShare(me.id, { numbers: ps.numbers, notes: ps.notes, names: ps.names });
			return { slug: share.slug, show: share.show };
		});
	}
}
