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
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		recapService: RecapService,
	) {
		super(meta, paramDef, async (_ps, me) => {
			await recapService.removeShare(me.id);
			return {};
		});
	}
}
