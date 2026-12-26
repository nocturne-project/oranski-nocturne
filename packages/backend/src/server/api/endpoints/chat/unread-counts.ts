/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import * as Redis from 'ioredis';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import type { ChatMessagesRepository } from '@/models/_.js';
import { ChatService } from '@/core/ChatService.js';

export const meta = {
	tags: ['chat'],
	requireCredential: true,
	kind: 'read:chat',
	res: {
		type: 'object',
		optional: false, nullable: false,
	},
	errors: {},
} as const;

export const paramDef = {
	type: 'object',
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.redis)
		private redisClient: Redis.Redis,
		@Inject(DI.chatMessagesRepository)
		private chatMessagesRepository: ChatMessagesRepository,

		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'read');

			// 未読の印がある会話だけ数える。「自分が送った・読んだ最後のメッセージ」より後を未読とする
			const keys = (await this.redisClient.smembers(`newChatMessagesExists:${me.id}`)).slice(0, 100);
			const counts: Record<string, number> = {};

			for (const key of keys) {
				const [type, otherId] = key.split(':');
				const scope = type === 'room'
					? '(m.toRoomId = :otherId)'
					: '((m.fromUserId = :meId AND m.toUserId = :otherId) OR (m.fromUserId = :otherId AND m.toUserId = :meId))';
				const params = { meId: me.id, otherId };

				const last = await this.chatMessagesRepository.createQueryBuilder('m')
					.select('MAX(m.id)', 'id')
					.where(scope, params)
					.andWhere('(m.fromUserId = :meId OR :meId = ANY(m.reads))', params)
					.getRawOne<{ id: string | null }>();

				const query = this.chatMessagesRepository.createQueryBuilder('m')
					.where(scope, params)
					.andWhere('m.fromUserId != :meId', params);
				if (last?.id) query.andWhere('m.id > :lastId', { lastId: last.id });

				const count = await query.take(100).getCount();
				if (count > 0) counts[otherId] = Math.min(count, 100);
			}

			return counts;
		});
	}
}
