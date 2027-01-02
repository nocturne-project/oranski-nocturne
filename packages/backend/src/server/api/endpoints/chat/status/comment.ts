/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatStatusInteractionService } from '@/core/ChatStatusInteractionService.js';
import { toChatStatusApiError, chatStatusErrors } from './errors.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	prohibitMoved: true,
	limit: {
		duration: ms('1hour'),
		max: 100,
	},
	kind: 'write:chat',
	errors: chatStatusErrors,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		statusId: { type: 'string', format: 'misskey:id' },
		text: { type: 'string', minLength: 1, maxLength: 2000 },
	},
	required: ['statusId', 'text'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
		private chatStatusInteractionService: ChatStatusInteractionService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');
			const text = ps.text.trim();
			if (text === '') throw new ApiError({ message: 'Invalid param.', code: 'INVALID_PARAM', id: '3d81ceae-475f-4600-b2a8-2bc116157532' });
			await this.chatStatusInteractionService.comment(me, ps.statusId, text).catch(toChatStatusApiError);
		});
	}
}
