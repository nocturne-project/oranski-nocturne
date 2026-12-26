/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import type { ChatProfilesRepository, UsersRepository, FollowingsRepository, BlockingsRepository } from '@/models/_.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { ChatService } from '@/core/ChatService.js';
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
		@Inject(DI.chatProfilesRepository)
		private chatProfilesRepository: ChatProfilesRepository,

		private userEntityService: UserEntityService,
		private chatService: ChatService,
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
			const profiles = users.length === 0 ? [] : await this.chatProfilesRepository.createQueryBuilder('p').where('p.userId IN (:...ids)', { ids: [...users.map(u => u.id), me.id] }).getMany();
			const myProfile = await this.chatProfilesRepository.findOneBy({ userId: me.id });
			const now = new Date();
			const status = (p: { statusText: string; statusExpiresAt: Date | null } | null | undefined) =>
				p && p.statusExpiresAt != null && p.statusExpiresAt > now ? p.statusText : null;

			const packed = await this.userEntityService.packMany(users, me);
			return {
				total,
				myStatus: status(myProfile),
				friends: packed.map(user => ({
					user,
					status: status(profiles.find(p => p.userId === user.id)),
					chatName: profiles.find(p => p.userId === user.id)?.name ?? null,
				})),
			};
		});
	}
}
