/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { DriveFilesRepository } from '@/models/_.js';
import { RoleService } from '@/core/RoleService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import { ChatService } from '@/core/ChatService.js';
import { ApiError } from '@/server/api/error.js';
import { ChatEntityService } from '@/core/entities/ChatEntityService.js';

export const meta = {
	tags: ['chat'],

	requireCredential: true,

	kind: 'write:chat',

	res: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'ChatRoom',
	},

	errors: {
		noSuchRoom: {
			message: 'No such room.',
			code: 'NO_SUCH_ROOM',
			id: 'fcdb0f92-bda6-47f9-bd05-343e0e020932',
		},
		noSuchFile: {
			message: 'No such file.',
			code: 'NO_SUCH_FILE',
			id: '2c6f0d1e-7b4a-4e53-9f0b-8a1d5c3e9b27',
		},
		fileNotAnImage: {
			message: 'The file specified as an icon is not an image.',
			code: 'FILE_NOT_AN_IMAGE',
			id: '7d1a9c54-0f3e-4b8a-b6c2-51e4a8f0d913',
		},
		sensitiveFile: {
			message: 'A sensitive file cannot be used as an icon.',
			code: 'SENSITIVE_FILE',
			id: 'a4e83b07-62d9-4c1f-8e5a-3b9f7d20c648',
		},
		restrictedByRole: {
			message: 'This feature is restricted by your role.',
			code: 'RESTRICTED_BY_ROLE',
			id: 'c92b5f6e-4a17-4d3b-9c80-e6f1a2b8d574',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		roomId: { type: 'string', format: 'misskey:id' },
		name: { type: 'string', maxLength: 256 },
		description: { type: 'string', maxLength: 1024 },
		iconId: { type: 'string', format: 'misskey:id', nullable: true },
	},
	required: ['roomId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private roleService: RoleService,
		private chatService: ChatService,
		private chatEntityService: ChatEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');

			const room = await this.chatService.findMyRoomById(me.id, ps.roomId);
			if (room == null) {
				throw new ApiError(meta.errors.noSuchRoom);
			}

			// アイコンに使えるのはオーナー本人の Drive の画像だけ(外すのはいつでもできる)
			if (ps.iconId != null) {
				const policies = await this.roleService.getUserPolicies(me.id);
				if (!policies.canUpdateBioMedia) throw new ApiError(meta.errors.restrictedByRole);

				const file = await this.driveFilesRepository.findOneBy({ id: ps.iconId });
				if (file == null || file.userId !== me.id) throw new ApiError(meta.errors.noSuchFile);
				if (!file.type.startsWith('image/')) throw new ApiError(meta.errors.fileNotAnImage);
				if (file.isSensitive) throw new ApiError(meta.errors.sensitiveFile);
			}

			const updated = await this.chatService.updateRoom(room, {
				name: ps.name,
				description: ps.description,
				iconId: ps.iconId,
			});

			return this.chatEntityService.packRoom(updated, me);
		});
	}
}
