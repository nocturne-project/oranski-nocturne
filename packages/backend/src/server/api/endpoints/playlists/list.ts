/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import ms from 'ms';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { PlaylistService } from '@/core/PlaylistService.js';

export const meta = {
	tags: ['playlists'],

	requireCredential: true,

	kind: 'read:account',

	limit: {
		duration: ms('1minute'),
		max: 60,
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
		private playlistService: PlaylistService,
	) {
		super(meta, paramDef, async (ps, me) => {
			return await this.playlistService.list(me);
		});
	}
}
