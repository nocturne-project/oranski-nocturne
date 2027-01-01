/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { ChatStatusService } from '@/core/ChatStatusService.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	kind: 'write:chat',
	limit: {
		duration: ms('1hour'),
		max: 100,
	},
	errors: {
		noSuchStatus: {
			message: 'No such status.',
			code: 'NO_SUCH_STATUS',
			id: '6d3b9a52-1f8e-4c07-b2d4-9a7e5c1f3b66',
		},
	},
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
		private chatStatusService: ChatStatusService,
	) {
		super(meta, paramDef, async (ps, me) => {
			if (!await this.chatStatusService.delete(me.id, ps.statusId)) throw new ApiError(meta.errors.noSuchStatus);
		});
	}
}
