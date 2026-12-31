/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ChatService } from '@/core/ChatService.js';
import { UserBlockingService } from '@/core/UserBlockingService.js';
import { ApiError } from '@/server/api/error.js';

// 個別チャットのピン留め。グループは chat/rooms/pin
export const meta = {
	tags: ['chat'],

	requireCredential: true,

	kind: 'write:chat',

	errors: {
		noSuchMessage: {
			message: 'No such message.',
			code: 'NO_SUCH_MESSAGE',
			id: '3b8f1d6c-92a4-4e07-a5c1-6f2d0b9e7a58',
		},
		blocked: {
			message: 'You are blocked by the user.',
			code: 'YOU_HAVE_BEEN_BLOCKED',
			id: 'e2a7c94f-5d13-4b68-9f0a-8c6b41d3e720',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		messageId: { type: 'string', format: 'misskey:id' },
		pinned: { type: 'boolean', default: true },
	},
	required: ['messageId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
		private userBlockingService: UserBlockingService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');

			const message = await this.chatService.findMessageById(ps.messageId);
			// 二人のどちらでも付け外しできる。当事者でないメッセージは、有る無しも区別させない
			if (message == null || message.toUserId == null || message.isSystemMessage || (message.fromUserId !== me.id && message.toUserId !== me.id)) {
				throw new ApiError(meta.errors.noSuchMessage);
			}

			// 付け外しの知らせが相手に届くので、相手にブロックされていたら断る
			const otherId = message.fromUserId === me.id ? message.toUserId : message.fromUserId;
			if (await this.userBlockingService.checkBlocked(otherId, me.id)) {
				throw new ApiError(meta.errors.blocked);
			}

			await this.chatService.setMessagePinned(message, ps.pinned, me.id);
		});
	}
}
