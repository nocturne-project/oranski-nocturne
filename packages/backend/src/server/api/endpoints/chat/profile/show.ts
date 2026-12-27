/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import type { ChatProfilesRepository, DriveFilesRepository } from '@/models/_.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import { UserFollowingService } from '@/core/UserFollowingService.js';
import { UserBlockingService } from '@/core/UserBlockingService.js';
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
	properties: {
		userId: { type: 'string', format: 'misskey:id' },
		// 自分のプロフィールが他人にどう見えるかの確認用(自分を指定したときだけ効く)
		previewAs: { type: 'string', enum: ['mutual', 'stranger'] },
	},
	required: ['userId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.chatProfilesRepository)
		private chatProfilesRepository: ChatProfilesRepository,
		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private driveFileEntityService: DriveFileEntityService,
		private userFollowingService: UserFollowingService,
		private userBlockingService: UserBlockingService,
		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'read');

			const preview = ps.userId === me.id ? ps.previewAs : undefined;
			const isMe = ps.userId === me.id && preview == null;
			const visible = preview != null ? preview === 'mutual' : isMe || (
				await this.userFollowingService.isMutual(me.id, ps.userId) &&
				!await this.userBlockingService.checkBlocked(ps.userId, me.id) &&
				!await this.userBlockingService.checkBlocked(me.id, ps.userId)
			);
			// 相互フォローでない人には、チャットプロフィールの中身を一切返さない
			if (!visible) return { visible: false };

			const profile = await this.chatProfilesRepository.findOneBy({ userId: ps.userId });
			const cover = profile?.coverFileId ? await this.driveFilesRepository.findOneBy({ id: profile.coverFileId }) : null;
			const statusAlive = profile?.statusExpiresAt != null && profile.statusExpiresAt > new Date();

			return {
				visible: true,
				bio: profile?.bio ?? '',
				coverFileId: isMe ? (profile?.coverFileId ?? null) : null,
				coverUrl: cover ? this.driveFileEntityService.getPublicUrl(cover) : null,
				status: statusAlive ? profile.statusText : null,
			};
		});
	}
}
