/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ApiError } from '@/server/api/error.js';
import { ChatStatusInteractionError } from '@/core/ChatStatusInteractionService.js';

export const chatStatusErrors = {
	noSuchStatus: {
		message: 'No such status.',
		code: 'NO_SUCH_STATUS',
		id: '6d3b9a52-1f8e-4c07-b2d4-9a7e5c1f3b66',
	},
	ownStatus: {
		message: 'You cannot react or comment to your own status.',
		code: 'OWN_STATUS',
		id: 'e4a1c7b9-2d5f-4a83-9b16-0c7e3f8a5d21',
	},
	cannotComment: {
		message: 'This user does not accept chat from you.',
		code: 'CANNOT_COMMENT',
		id: 'a92d4e6c-8b31-4f57-a0d2-5e1b9c7f4a08',
	},
	noSuchEmoji: {
		message: 'No such emoji.',
		code: 'NO_SUCH_EMOJI',
		id: '37c8f2a5-9e14-4b6d-8c73-d1a0b5e9f246',
	},
} as const;

export function toChatStatusApiError(err: unknown): never {
	if (err instanceof ChatStatusInteractionError) throw new ApiError(chatStatusErrors[err.reason]);
	throw err;
}
