/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatStatusError, ChatStatusService } from '@/core/ChatStatusService.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	prohibitMoved: true,
	kind: 'write:chat',
	requireFile: true,
	limit: {
		duration: ms('1hour'),
		max: 30,
	},
	errors: {
		unsupportedFile: {
			message: 'This file cannot be used.',
			code: 'UNSUPPORTED_FILE',
			id: '0f3a6f0e-6f0a-4a55-9a86-6f4f0a7e8c11',
		},
		tooLarge: {
			message: 'The file is too large.',
			code: 'FILE_TOO_LARGE',
			id: '5a0d2f7b-3b7e-4a64-8a0f-2f5d7c1b9e22',
		},
		captureUnknown: {
			message: 'The capture date of this file is unknown.',
			code: 'CAPTURE_DATE_UNKNOWN',
			id: '9c1e4b3a-7d52-4f0e-a1b6-8e2c5d9f4a33',
		},
		captureTooOld: {
			message: 'This file was not captured recently.',
			code: 'CAPTURE_TOO_OLD',
			id: 'b7f2a9d1-4c68-4e3a-9f05-1a6d8c3e7b44',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		status: { type: 'string', minLength: 1, maxLength: 30 },
		source: { type: 'string', enum: ['camera', 'library'] },
		start: { type: 'number', minimum: 0, maximum: 600, default: 0 },
	},
	required: ['status', 'source'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatService: ChatService,
		private chatStatusService: ChatStatusService,
	) {
		super(meta, paramDef, async (ps, me, _, file, cleanup) => {
			try {
				await this.chatService.checkChatAvailability(me.id, 'write');
				const status = ps.status.trim();
				if (status === '') throw new ApiError({ message: 'Invalid param.', code: 'INVALID_PARAM', id: '3d81ceae-475f-4600-b2a8-2bc116157532' });

				await this.chatStatusService.create(me.id, status, { path: file!.path, source: ps.source, start: ps.start }).catch(err => {
					if (!(err instanceof ChatStatusError)) throw err;
					throw new ApiError({ unsupported: meta.errors.unsupportedFile, tooLarge: meta.errors.tooLarge, captureUnknown: meta.errors.captureUnknown, captureTooOld: meta.errors.captureTooOld }[err.reason]);
				});
			} finally {
				cleanup!();
			}
		});
	}
}
