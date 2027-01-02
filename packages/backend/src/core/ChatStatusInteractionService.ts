/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { In, MoreThan } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { BlockingsRepository, ChatApprovalsRepository, ChatMessagesRepository, ChatStatusCommentsRepository, ChatStatusReactionsRepository, ChatStatusesRepository, MiChatStatus, MiUser, UsersRepository } from '@/models/_.js';
import { ChatService } from '@/core/ChatService.js';
import { CacheService } from '@/core/CacheService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { ReactionService } from '@/core/ReactionService.js';
import { UserFollowingService } from '@/core/UserFollowingService.js';
import { UserBlockingService } from '@/core/UserBlockingService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { IdService } from '@/core/IdService.js';
import { bindThis } from '@/decorators.js';

export class ChatStatusInteractionError extends Error {
	constructor(public readonly reason: 'noSuchStatus' | 'ownStatus' | 'cannotComment' | 'noSuchEmoji') {
		super(reason);
	}
}

const CUSTOM_EMOJI = /^:([\w+-]+)(?:@\.)?:$/;

/**
 * 一言へのリアクションとコメント。見える範囲はここで絞る。
 * 一言主には全員分(ブロック・ミュート・凍結・退会の人を除く)、ほかの人には自分の分だけを返す。
 */
@Injectable()
export class ChatStatusInteractionService {
	constructor(
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,
		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,
		@Inject(DI.chatApprovalsRepository)
		private chatApprovalsRepository: ChatApprovalsRepository,
		@Inject(DI.chatMessagesRepository)
		private chatMessagesRepository: ChatMessagesRepository,
		@Inject(DI.chatStatusesRepository)
		private chatStatusesRepository: ChatStatusesRepository,
		@Inject(DI.chatStatusReactionsRepository)
		private chatStatusReactionsRepository: ChatStatusReactionsRepository,
		@Inject(DI.chatStatusCommentsRepository)
		private chatStatusCommentsRepository: ChatStatusCommentsRepository,

		private chatService: ChatService,
		private cacheService: CacheService,
		private customEmojiService: CustomEmojiService,
		private reactionService: ReactionService,
		private userFollowingService: UserFollowingService,
		private userBlockingService: UserBlockingService,
		private userEntityService: UserEntityService,
		private idService: IdService,
	) {
	}

	/** 生きていて、自分が見られる一言と持ち主。見られないものは「無い」と区別させない */
	@bindThis
	private async findVisible(meId: string, statusId: string): Promise<{ status: MiChatStatus; owner: MiUser }> {
		const status = await this.chatStatusesRepository.findOneBy({ id: statusId, expiresAt: MoreThan(new Date()) });
		const owner = status == null ? null : await this.usersRepository.findOneBy({ id: status.userId });
		const visible = owner != null && !owner.isDeleted && owner.host == null && (owner.id === meId || (
			!owner.isSuspended &&
			await this.userFollowingService.isMutual(meId, owner.id) &&
			!await this.userBlockingService.checkBlocked(owner.id, meId) &&
			!await this.userBlockingService.checkBlocked(meId, owner.id)
		));
		if (!visible) throw new ChatStatusInteractionError('noSuchStatus');
		return { status: status!, owner: owner! };
	}

	/** 渡した利用者のうち、一言主に見せない人 */
	@bindThis
	private async hiddenFrom(ownerId: string, userIds: string[]): Promise<Set<string>> {
		if (userIds.length === 0) return new Set();
		const [gone, blocks, mutes] = await Promise.all([
			this.usersRepository.find({ where: [{ id: In(userIds), isSuspended: true }, { id: In(userIds), isDeleted: true }], select: { id: true } }),
			this.blockingsRepository.find({ where: [{ blockerId: ownerId, blockeeId: In(userIds) }, { blockeeId: ownerId, blockerId: In(userIds) }] }),
			this.cacheService.userMutingsCache.fetch(ownerId),
		]);
		return new Set([
			...gone.map(u => u.id),
			...blocks.map(b => b.blockerId === ownerId ? b.blockeeId : b.blockerId),
			...userIds.filter(id => mutes.has(id)),
		]);
	}

	/** チャットを送れる相手か(受付の設定と権限)。送れない相手にはコメント欄を出さない */
	@bindThis
	private async canComment(meId: string, owner: MiUser): Promise<boolean> {
		if (!(await this.chatService.getChatAvailability(meId)).write) return false;
		if (!(await this.chatService.getChatAvailability(owner.id)).write) return false;
		// 一言を見られるのは相互フォローだけなので、残るのは「受け付けない」の設定
		return owner.chatScope !== 'none' || await this.chatApprovalsRepository.existsBy({ userId: owner.id, otherId: meId });
	}

	@bindThis
	public async react(meId: string, statusId: string, input: string): Promise<void> {
		const { owner } = await this.findVisible(meId, statusId);
		if (owner.id === meId) throw new ChatStatusInteractionError('ownStatus');

		const custom = input.match(CUSTOM_EMOJI);
		let reaction: string;
		if (custom == null) {
			reaction = this.reactionService.normalize(input);
		} else {
			if (!(await this.customEmojiService.localEmojisCache.fetch()).has(custom[1])) throw new ChatStatusInteractionError('noSuchEmoji');
			reaction = `:${custom[1]}:`;
		}

		await this.chatStatusReactionsRepository.upsert({ statusId, userId: meId, reaction }, ['statusId', 'userId']);
	}

	@bindThis
	public async unreact(meId: string, statusId: string): Promise<void> {
		await this.findVisible(meId, statusId);
		await this.chatStatusReactionsRepository.delete({ statusId, userId: meId });
	}

	@bindThis
	public async comment(me: MiUser, statusId: string, text: string) {
		const { owner } = await this.findVisible(me.id, statusId);
		if (owner.id === me.id) throw new ChatStatusInteractionError('ownStatus');
		if (!await this.canComment(me.id, owner)) throw new ChatStatusInteractionError('cannotComment');

		const message = await this.chatService.createMessageToUser(me, owner, { text, meta: { statusId } as any });
		// 送っている間に一言が消えた場合、チャットの文は届いたまま(引用は「消えました」になる)
		await this.chatStatusCommentsRepository.createQueryBuilder()
			.insert()
			.values({ messageId: message.id, statusId, userId: me.id })
			.execute()
			.catch(async err => {
				if (await this.chatStatusesRepository.existsBy({ id: statusId })) throw err;
			});
		return message;
	}

	/** 一言 1 件のリアクションとコメント。持ち主でなければ自分の分だけ */
	@bindThis
	public async show(me: MiUser, statusId: string) {
		const { owner } = await this.findVisible(me.id, statusId);
		const own = owner.id === me.id;
		const where = own ? { statusId } : { statusId, userId: me.id };
		const [reactions, comments] = await Promise.all([
			this.chatStatusReactionsRepository.findBy(where),
			this.chatStatusCommentsRepository.findBy(where),
		]);
		const hidden = own ? await this.hiddenFrom(owner.id, [...new Set([...reactions, ...comments].map(x => x.userId))]) : new Set<string>();
		const messages = comments.length === 0 ? [] : await this.chatMessagesRepository.findBy({ id: In(comments.map(c => c.messageId)) });
		const now = new Date();
		const shownReactions = reactions.filter(r => !hidden.has(r.userId));
		const shownComments = messages
			.filter(m => !hidden.has(m.fromUserId) && (m.expiresAt == null || m.expiresAt > now))
			.sort((a, b) => a.id < b.id ? -1 : 1);
		const users = new Map((await this.userEntityService.packMany([...new Set([...shownReactions.map(r => r.userId), ...shownComments.map(m => m.fromUserId)])], me)).map(u => [u.id, u]));

		return {
			own,
			canComment: !own && await this.canComment(me.id, owner),
			myReaction: own ? null : shownReactions[0]?.reaction ?? null,
			reactions: shownReactions.map(r => ({ user: users.get(r.userId)!, reaction: r.reaction })),
			comments: shownComments.map(m => ({ id: m.id, createdAt: this.idService.parse(m.id).date.toISOString(), user: users.get(m.fromUserId)!, text: m.text ?? '' })),
		};
	}

	/**
	 * 一覧の♥を付ける一言。自分の一言は見える反応があるもの、他人の一言は自分が反応・コメントしたもの。
	 * 他人どうしの反応は数えない
	 */
	@bindThis
	public async marked(meId: string, mineIds: string[], otherIds: string[]): Promise<Set<string>> {
		const marked = new Set<string>();
		const where = [
			...(mineIds.length > 0 ? [{ statusId: In(mineIds) }] : []),
			...(otherIds.length > 0 ? [{ statusId: In(otherIds), userId: meId }] : []),
		];
		if (where.length === 0) return marked;
		const rows = (await Promise.all([
			this.chatStatusReactionsRepository.findBy(where),
			this.chatStatusCommentsRepository.findBy(where),
		])).flat();
		const hidden = await this.hiddenFrom(meId, [...new Set(rows.map(r => r.userId).filter(id => id !== meId))]);
		for (const row of rows) {
			if (!hidden.has(row.userId)) marked.add(row.statusId);
		}
		return marked;
	}
}
