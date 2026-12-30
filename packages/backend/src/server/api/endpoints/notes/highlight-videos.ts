/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { NotesRepository, DriveFilesRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { CacheService } from '@/core/CacheService.js';
import { QueryService } from '@/core/QueryService.js';
import { IdService } from '@/core/IdService.js';
import { FeaturedService } from '@/core/FeaturedService.js';
import { fetchVideoHighlightNotes } from '@/misc/video-highlight.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['notes'],

	requireCredential: true,
	kind: 'read:account',
	allowGet: true,
	cacheSec: 1800,

	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Note',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
		untilId: { type: 'string', format: 'misskey:id' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private cacheService: CacheService,
		private noteEntityService: NoteEntityService,
		private queryService: QueryService,
		private idService: IdService,
		private featuredService: FeaturedService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const deps = {
				notesRepository: this.notesRepository,
				driveFilesRepository: this.driveFilesRepository,
				idService: this.idService,
				queryService: this.queryService,
				cacheService: this.cacheService,
				noteEntityService: this.noteEntityService,
			};
			// 全体のハイライト(上位 50 件)のうち動画・音声のあるもの
			const noteIds = await this.featuredService.getGlobalNotesRanking(50);
			return await fetchVideoHighlightNotes(deps, { sort: 'new', limit: ps.limit, untilId: ps.untilId, noteIds }, me);
		});
	}
}
