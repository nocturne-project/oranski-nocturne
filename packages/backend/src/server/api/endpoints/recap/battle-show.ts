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
		noSuchRecap: { message: 'NO_SUCH_RECAP', code: 'NO_SUCH_RECAP', id: 'b559e28b-c064-487e-9403-0bf20b255ba7' },
		signinRequired: { message: 'SIGNIN_REQUIRED', code: 'SIGNIN_REQUIRED', id: '1b4c6861-d9fb-4dab-88f1-6f952f4d004b' },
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
			const battle = await recapService.findBattle(ps.slug);
			const share = battle ? await recapService.findShare(battle.targetSlug) : null;
			if (battle == null || share == null || !share.show.numbers) throw new ApiError(meta.errors.noSuchRecap);
			const [owner, challenger] = await Promise.all([recapService.findOwner(share.userId), recapService.findOwner(battle.userId)]);
			if (owner == null || challenger == null) throw new ApiError(meta.errors.noSuchRecap);
			if (me == null && (owner.requireSigninToViewContents || challenger.requireSigninToViewContents)) throw new ApiError(meta.errors.signinRequired);
			const side = async (user: typeof owner) => {
				const stats = await recapService.getStats(user);
				const data = await recapService.present(user, stats, { numbers: true, notes: false, names: false }, me?.id === user.id ? null : me);
				return { user: data.user, numbers: recapService.battleNumbers(stats) };
			};
			const [a, b] = [await side(owner), await side(challenger)];
			return { owner: a, challenger: b, ownerSlug: share.slug };
		});
	}
}
