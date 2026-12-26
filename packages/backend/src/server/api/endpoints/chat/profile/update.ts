/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import type { ChatProfilesRepository, DriveFilesRepository } from '@/models/_.js';
import { ApiError } from '@/server/api/error.js';
import { ChatService } from '@/core/ChatService.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	prohibitMoved: true,
	kind: 'write:chat',
	limit: {
		duration: ms('1hour'),
		max: 100,
	},
	errors: {
		noSuchFile: {
			message: 'No such file.',
			code: 'NO_SUCH_FILE',
			id: '7b1c6f1e-2f0a-4d0c-9a55-0c2c1f0a9d05',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		name: { type: 'string', nullable: true, maxLength: 64 },
		bio: { type: 'string', maxLength: 512 },
		coverFileId: { type: 'string', format: 'misskey:id', nullable: true },
		status: { type: 'string', maxLength: 30 },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.chatProfilesRepository)
		private chatProfilesRepository: ChatProfilesRepository,
		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');

			const values: Record<string, unknown> = {};
			if (ps.name !== undefined) values.name = ps.name?.trim() || null;
			if (ps.bio !== undefined) values.bio = ps.bio;
			if (ps.coverFileId !== undefined) {
				if (ps.coverFileId != null) {
					const file = await this.driveFilesRepository.findOneBy({ id: ps.coverFileId, userId: me.id });
					if (file == null || !file.type.startsWith('image/')) throw new ApiError(meta.errors.noSuchFile);
				}
				values.coverFileId = ps.coverFileId;
			}
			if (ps.status !== undefined) {
				values.statusText = ps.status.trim();
				values.statusExpiresAt = ps.status.trim() === '' ? null : new Date(Date.now() + 24 * 60 * 60 * 1000);
			}
			if (Object.keys(values).length === 0) return;

			await this.chatProfilesRepository.createQueryBuilder().insert()
				.values({ userId: me.id, ...values })
				.orUpdate(Object.keys(values), ['userId'])
				.execute();
		});
	}
}
