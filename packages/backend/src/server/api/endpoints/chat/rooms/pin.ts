/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ChatService } from '@/core/ChatService.js';
import { ApiError } from '@/server/api/error.js';

export const meta = {
	tags: ['chat'],

	requireCredential: true,

	kind: 'write:chat',

	errors: {
		noSuchRoom: {
			message: 'No such room.',
			code: 'NO_SUCH_ROOM',
			id: '1a0c2b0e-6b7f-4f0a-9d55-3d1d7a1c9b21',
		},
		noSuchMessage: {
			message: 'No such message.',
			code: 'NO_SUCH_MESSAGE',
			id: '7c4e9a52-1f3d-4a86-b0c7-5e2a8d6f4b13',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		roomId: { type: 'string', format: 'misskey:id' },
		messageId: { type: 'string', format: 'misskey:id', nullable: true },
	},
	required: ['roomId', 'messageId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');

			const room = await this.chatService.findRoomById(ps.roomId);
			// 参加者なら誰でも付け外しできる
			if (room == null || !await this.chatService.isRoomMember(room, me.id)) {
				throw new ApiError(meta.errors.noSuchRoom);
			}

			if (ps.messageId == null) {
				await this.chatService.setPinnedMessage(room, null);
				return;
			}

			const message = await this.chatService.findMessageById(ps.messageId);
			if (message == null || message.toRoomId !== room.id || message.isSystemMessage) {
				throw new ApiError(meta.errors.noSuchMessage);
			}

			await this.chatService.setPinnedMessage(room, message);
		});
	}
}
