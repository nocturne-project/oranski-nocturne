/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { ChatService, ChatMessageAccessError } from '@/core/ChatService.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	prohibitMoved: true,
	kind: 'write:chat',
	limit: {
		duration: ms('1hour'),
		max: 500,
	},
	res: {
		type: 'object',
		optional: false, nullable: true,
	},
	errors: {
		cannotAct: {
			message: 'You cannot do that.',
			code: 'CANNOT_ACT',
			id: '7b1c6f1e-2f0a-4d0c-9a55-0c2c1f0a9d04',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		messageId: { type: 'string', format: 'misskey:id' },
		choice: { type: 'integer', minimum: 0, maximum: 5 },
	},
	required: ['messageId', 'choice'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');
			try {
				return await this.chatService.actOnMessage(ps.messageId, me.id, ps.choice);
			} catch (err) {
				if (err instanceof ChatMessageAccessError) throw new ApiError(meta.errors.cannotAct);
				throw err;
			}
		});
	}
}
