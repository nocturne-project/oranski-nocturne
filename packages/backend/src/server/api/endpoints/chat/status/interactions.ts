/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatStatusInteractionService } from '@/core/ChatStatusInteractionService.js';
import { toChatStatusApiError, chatStatusErrors } from './errors.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	res: {
		type: 'object',
		optional: false, nullable: false,
	},
	kind: 'read:chat',
	errors: chatStatusErrors,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		statusId: { type: 'string', format: 'misskey:id' },
	},
	required: ['statusId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
		private chatStatusInteractionService: ChatStatusInteractionService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'read');
			return await this.chatStatusInteractionService.show(me, ps.statusId).catch(toChatStatusApiError);
		});
	}
}
