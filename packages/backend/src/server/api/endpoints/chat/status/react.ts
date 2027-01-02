/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatStatusInteractionService } from '@/core/ChatStatusInteractionService.js';
import { toChatStatusApiError, chatStatusErrors } from './errors.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	prohibitMoved: true,
	limit: {
		duration: ms('1hour'),
		max: 300,
	},
	kind: 'write:chat',
	errors: chatStatusErrors,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		statusId: { type: 'string', format: 'misskey:id' },
		reaction: { type: 'string', minLength: 1, maxLength: 260 },
	},
	required: ['statusId', 'reaction'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
		private chatStatusInteractionService: ChatStatusInteractionService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');
			await this.chatStatusInteractionService.react(me.id, ps.statusId, ps.reaction).catch(toChatStatusApiError);
		});
	}
}
