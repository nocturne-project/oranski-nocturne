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
		max: 120,
	},

	errors: {
		noSuchPlaylist: { message: 'No such playlist.', code: 'NO_SUCH_PLAYLIST', id: playlistErrorIds.noSuchPlaylist },
		cannotAdd: { message: 'This file cannot be added.', code: 'CANNOT_ADD', id: playlistErrorIds.cannotAdd },
		alreadyAdded: { message: 'Already added.', code: 'ALREADY_ADDED', id: playlistErrorIds.alreadyAdded },
		tooManyItems: { message: 'You cannot add any more items.', code: 'TOO_MANY_ITEMS', id: playlistErrorIds.tooManyItems },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		playlistId: { type: 'string', format: 'misskey:id' },
		noteId: { type: 'string', format: 'misskey:id' },
		fileId: { type: 'string', format: 'misskey:id' },
	},
	required: ['playlistId', 'noteId', 'fileId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private playlistService: PlaylistService,
	) {
		super(meta, paramDef, async (ps, me) => {
			try {
				return await this.playlistService.addItem(me, ps.playlistId, ps.noteId, ps.fileId);
			} catch (e) {
				throw toPlaylistApiError(e, meta.errors);
			}
		});
	}
}
