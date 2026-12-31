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
	kind: 'read:account',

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
			const stats = await recapService.getStats(me);
			const share = await recapService.getMyShare(me.id);
			return {
				data: await recapService.present(me, stats, { numbers: true, notes: true, names: true }, me),
				share: share ? { slug: share.slug, show: share.show } : null,
				hasBattle: await recapService.hasBattle(me.id),
			};
		});
	}
}
