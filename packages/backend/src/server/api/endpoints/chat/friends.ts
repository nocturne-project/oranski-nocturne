/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import type { UsersRepository, FollowingsRepository, BlockingsRepository } from '@/models/_.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatStatusService } from '@/core/ChatStatusService.js';
import { ChatStatusInteractionService } from '@/core/ChatStatusInteractionService.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';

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
	properties: {
		query: { type: 'string', maxLength: 100 },
		limit: { type: 'integer', minimum: 1, maximum: 200, default: 100 },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,
		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,
		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,

		private userEntityService: UserEntityService,
		private chatService: ChatService,
		private chatStatusService: ChatStatusService,
		private chatStatusInteractionService: ChatStatusInteractionService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'read');

			// 相互フォロー(ブロック関係・凍結・削除済みを除く)
			const following = this.followingsRepository.createQueryBuilder('f').select('f.followeeId').where('f.followerId = :meId');
			const followers = this.followingsRepository.createQueryBuilder('g').select('g.followerId').where('g.followeeId = :meId');
			const blocking = this.blockingsRepository.createQueryBuilder('b').select('b.blockeeId').where('b.blockerId = :meId');
			const blockedBy = this.blockingsRepository.createQueryBuilder('c').select('c.blockerId').where('c.blockeeId = :meId');

			const query = this.usersRepository.createQueryBuilder('user')
				.where(`user.id IN (${following.getQuery()})`)
				.andWhere(`user.id IN (${followers.getQuery()})`)
				.andWhere(`user.id NOT IN (${blocking.getQuery()})`)
				.andWhere(`user.id NOT IN (${blockedBy.getQuery()})`)
				.andWhere('user.isSuspended = FALSE')
				.andWhere('user.isDeleted = FALSE')
				.andWhere('user.host IS NULL')
				.setParameters({ meId: me.id });

			const total = await query.getCount();

			if (ps.query) {
				query.andWhere('(user.usernameLower LIKE :q OR LOWER(user.name) LIKE :q)', { q: `%${sqlLikeEscape(ps.query.toLowerCase())}%` });
			}

			const users = await query.orderBy('user.usernameLower', 'ASC').take(ps.limit).getMany();
			// 一言の履歴と写真・動画も、一言と同じ相手にだけ返す
			const alive = await this.chatStatusService.findAlive([...users.map(u => u.id), me.id]);
			const marked = await this.chatStatusInteractionService.marked(
				me.id,
				(alive.get(me.id) ?? []).map(s => s.id),
				users.flatMap(u => (alive.get(u.id) ?? []).map(s => s.id)),
			);
			const item = (userId: string) => {
				const statuses = (alive.get(userId) ?? []).map(s => ({ ...this.chatStatusService.pack(s), marked: marked.has(s.id) }));
				return { status: statuses.at(-1)?.text ?? null, statuses };
			};

			const packed = await this.userEntityService.packMany(users, me);
			const mine = item(me.id);
			return {
				total,
				myStatus: mine.status,
				myStatuses: mine.statuses,
				friends: packed.map(user => ({ user, ...item(user.id) })),
			};
		});
	}
}
