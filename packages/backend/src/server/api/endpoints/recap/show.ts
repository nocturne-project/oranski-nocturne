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

	requireCredential: false,

	limit: {
		duration: ms('1min'),
		max: 30,
	},

	errors: {
		noSuchRecap: { message: 'NO_SUCH_RECAP', code: 'NO_SUCH_RECAP', id: '16eb0324-76d1-4c13-8907-ee0fd8fd3170' },
		signinRequired: { message: 'SIGNIN_REQUIRED', code: 'SIGNIN_REQUIRED', id: 'fd15b24b-885a-4d17-a5e6-0f219744713b' },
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
			if (owner.requireSigninToViewContents && me == null) throw new ApiError(meta.errors.signinRequired);
			const stats = await recapService.getStats(owner);
			return {
				data: await recapService.present(owner, stats, share.show, me),
				isOwner: me?.id === owner.id,
				canBattle: share.show.numbers,
			};
		});
	}
}
