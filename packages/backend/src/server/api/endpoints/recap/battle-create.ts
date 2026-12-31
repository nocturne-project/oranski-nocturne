/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { RecapService } from '@/core/RecapService.js';
import { ApiError } from '../../error.js';

export const meta = {
	tags: ['recap'],

	requireCredential: true,
	kind: 'write:account',
	prohibitMoved: true,

	limit: {
		duration: ms('1min'),
		max: 10,
	},

	errors: {
		noSuchRecap: { message: 'NO_SUCH_RECAP', code: 'NO_SUCH_RECAP', id: 'bfa7fbb9-07fc-4728-8114-23d648326a3a' },
		numbersHidden: { message: 'NUMBERS_HIDDEN', code: 'NUMBERS_HIDDEN', id: '5f061a4a-da1b-4951-8585-b3a939c4e15c' },
		yourself: { message: 'YOURSELF', code: 'YOURSELF', id: 'e95ddd7b-df4a-43bb-b7fe-4801cef5c8ca' },
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		slug: { type: 'string', pattern: '^[0-9a-zA-Z]{8}$' },
	},
	required: ['slug'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		recapService: RecapService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const share = await recapService.findShare(ps.slug);
			const owner = share ? await recapService.findOwner(share.userId) : null;
			if (share == null || owner == null) throw new ApiError(meta.errors.noSuchRecap);
			if (!share.show.numbers) throw new ApiError(meta.errors.numbersHidden);
			if (owner.id === me.id) throw new ApiError(meta.errors.yourself);
			return { slug: await recapService.saveBattle(me.id, share.slug) };
		});
	}
}
