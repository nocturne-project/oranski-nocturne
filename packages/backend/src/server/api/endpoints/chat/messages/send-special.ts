/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { GetterService } from '@/server/api/GetterService.js';
import { ApiError } from '@/server/api/error.js';
import { ChatService } from '@/core/ChatService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { DI } from '@/di-symbols.js';
import type { ChatRoomMembershipsRepository } from '@/models/_.js';
import { DICE_FACES, DICE_MAX_COUNT, JANKEN_SECONDS, POLL_DURATIONS, POLL_MAX_CHOICES, ROULETTE_MAX_ITEMS, rollDice, type ChatMeta } from '@/misc/chat-game.js';
import { randomInt } from 'node:crypto';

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
		optional: false, nullable: false,
	},
	errors: {
		invalidParam: {
			message: 'Invalid parameter.',
			code: 'INVALID_CHAT_SPECIAL',
			id: '7b1c6f1e-2f0a-4d0c-9a55-0c2c1f0a9d01',
		},
		noSuchRoom: {
			message: 'No such room.',
			code: 'NO_SUCH_ROOM',
			id: '7b1c6f1e-2f0a-4d0c-9a55-0c2c1f0a9d02',
		},
		noSuchEmoji: {
			message: 'No such emoji.',
			code: 'NO_SUCH_EMOJI',
			id: '7b1c6f1e-2f0a-4d0c-9a55-0c2c1f0a9d03',
		},
		noSuchReplyTarget: {
			message: 'No such message to reply to.',
			code: 'NO_SUCH_REPLY_TARGET',
			id: 'e5d2a9f7-4b18-4c63-a0e5-7f91c3b6d842',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		toUserId: { type: 'string', format: 'misskey:id' },
		toRoomId: { type: 'string', format: 'misskey:id' },
		replyId: { type: 'string', format: 'misskey:id' },
		kind: { type: 'string', enum: ['stamp', 'dice', 'janken', 'roulette', 'poll'] },
		emoji: { type: 'string', maxLength: 128 },
		count: { type: 'integer', minimum: 1, maximum: DICE_MAX_COUNT },
		faces: { type: 'integer', minimum: 6, maximum: 100 },
		items: { type: 'array', minItems: 2, maxItems: ROULETTE_MAX_ITEMS, items: { type: 'string', minLength: 1, maxLength: 30 } },
		question: { type: 'string', minLength: 1, maxLength: 100 },
		options: { type: 'array', minItems: 2, maxItems: POLL_MAX_CHOICES, items: { type: 'string', minLength: 1, maxLength: 50 } },
		duration: { type: 'string', enum: ['1h', '1d', 'none'] },
	},
	required: ['kind'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.chatRoomMembershipsRepository)
		private chatRoomMembershipsRepository: ChatRoomMembershipsRepository,

		private getterService: GetterService,
		private chatService: ChatService,
		private customEmojiService: CustomEmojiService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'write');
			if ((ps.toUserId == null) === (ps.toRoomId == null) || ps.toUserId === me.id) throw new ApiError(meta.errors.invalidParam);

			const room = ps.toRoomId ? await this.chatService.findRoomById(ps.toRoomId) : null;
			if (ps.toRoomId && room == null) throw new ApiError(meta.errors.noSuchRoom);
			const toUser = ps.toUserId ? await this.getterService.getUser(ps.toUserId) : null;

			let text: string;
			let chatMeta: ChatMeta;
			if (ps.kind === 'stamp') {
				const name = ps.emoji?.replaceAll(':', '') ?? '';
				if ((await this.customEmojiService.localEmojisCache.fetch()).get(name) == null) throw new ApiError(meta.errors.noSuchEmoji);
				text = `:${name}:`;
				chatMeta = { type: 'stamp', emoji: name };
			} else if (ps.kind === 'dice') {
				if (!(DICE_FACES as readonly number[]).includes(ps.faces ?? 6)) throw new ApiError(meta.errors.invalidParam);
				const values = rollDice(ps.count ?? 1, ps.faces ?? 6);
				text = `🎲 サイコロ: ${values.join(' + ')} = ${values.reduce((a, b) => a + b, 0)}`;
				chatMeta = { type: 'dice', faces: ps.faces ?? 6, values };
			} else if (ps.kind === 'janken') {
				const participants = room
					? [...new Set([room.ownerId, ...(await this.chatRoomMembershipsRepository.findBy({ roomId: room.id })).map(x => x.userId)])]
					: [me.id, toUser!.id];
				text = '✊✌️✋ じゃんけん';
				chatMeta = { type: 'janken', closesAt: new Date(Date.now() + JANKEN_SECONDS * 1000).toISOString(), participants, choices: {} };
			} else if (ps.kind === 'roulette') {
				if (ps.items == null) throw new ApiError(meta.errors.invalidParam);
				const winner = randomInt(ps.items.length);
				text = `🎯 ルーレット: ${ps.items[winner]}`;
				chatMeta = { type: 'roulette', items: ps.items, winner };
			} else {
				if (ps.question == null || ps.options == null) throw new ApiError(meta.errors.invalidParam);
				const duration = POLL_DURATIONS[ps.duration ?? '1d'];
				text = `📊 アンケート: ${ps.question}`;
				chatMeta = { type: 'poll', question: ps.question, options: ps.options, closesAt: duration == null ? null : new Date(Date.now() + duration).toISOString(), choices: {} };
			}

			if (ps.replyId != null && !(await this.chatService.isReplyTarget(ps.replyId, me.id, room ? { toRoomId: room.id } : { toUserId: toUser!.id }))) {
				throw new ApiError(meta.errors.noSuchReplyTarget);
			}

			const message = room
				? await this.chatService.createMessageToRoom(me, room, { text, meta: chatMeta, replyId: ps.replyId })
				: await this.chatService.createMessageToUser(me, toUser!, { text, meta: chatMeta, replyId: ps.replyId });

			// 締切で結果を配り直す(再起動で失われても、次に読んだときに締切を判定する)
			if (chatMeta.type === 'janken') {
				setTimeout(() => {
					this.chatService.publishMetaUpdate(message.id).catch(() => {});
				}, JANKEN_SECONDS * 1000 + 200);
			}

			return message;
		});
	}
}
