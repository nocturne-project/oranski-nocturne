/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import ms from 'ms';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { PlaylistService, playlistErrorIds } from '@/core/PlaylistService.js';
import { playlistVisibilities } from '@/models/Playlist.js';
import { toPlaylistApiError } from '@/server/api/playlist-error.js';

export const meta = {
	tags: ['playlists'],

	requireCredential: true,

	prohibitMoved: true,

	kind: 'write:account',

	limit: {
		duration: ms('1hour'),
		max: 120,
	},

	errors: {
		noSuchPlaylist: { message: 'No such playlist.', code: 'NO_SUCH_PLAYLIST', id: playlistErrorIds.noSuchPlaylist },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		playlistId: { type: 'string', format: 'misskey:id' },
		name: { type: 'string', minLength: 1, maxLength: 100 },
		visibility: { type: 'string', enum: playlistVisibilities },
	},
	required: ['playlistId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private playlistService: PlaylistService,
	) {
		super(meta, paramDef, async (ps, me) => {
			try {
				return await this.playlistService.update(me, ps.playlistId, { name: ps.name, visibility: ps.visibility });
			} catch (e) {
				throw toPlaylistApiError(e, meta.errors);
			}
		});
	}
}
