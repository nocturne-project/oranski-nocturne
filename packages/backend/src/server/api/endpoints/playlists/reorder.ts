/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import ms from 'ms';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { PlaylistService, playlistErrorIds } from '@/core/PlaylistService.js';
import { toPlaylistApiError } from '@/server/api/playlist-error.js';

export const meta = {
	tags: ['playlists'],

	requireCredential: true,

	prohibitMoved: true,

	kind: 'write:account',

	limit: {
		duration: ms('1hour'),
		max: 300,
	},

	errors: {
		noSuchPlaylist: { message: 'No such playlist.', code: 'NO_SUCH_PLAYLIST', id: playlistErrorIds.noSuchPlaylist },
		noSuchItem: { message: 'No such item.', code: 'NO_SUCH_ITEM', id: playlistErrorIds.noSuchItem },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		playlistId: { type: 'string', format: 'misskey:id' },
		itemIds: { type: 'array', maxItems: 200, uniqueItems: true, items: { type: 'string', format: 'misskey:id' } },
	},
	required: ['playlistId', 'itemIds'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private playlistService: PlaylistService,
	) {
		super(meta, paramDef, async (ps, me) => {
			try {
				return await this.playlistService.reorder(me, ps.playlistId, ps.itemIds);
			} catch (e) {
				throw toPlaylistApiError(e, meta.errors);
			}
		});
	}
}
