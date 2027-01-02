/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DI } from '@/di-symbols.js';
import type { MiUser, ChatMessagesRepository, MiChatMessage, ChatRoomsRepository, MiChatRoom, MiChatRoomInvitation, ChatRoomInvitationsRepository, MiChatRoomMembership, ChatRoomMembershipsRepository, DriveFilesRepository, MiDriveFile, ChatStatusesRepository, UsersRepository, FollowingsRepository, BlockingsRepository } from '@/models/_.js';
import { awaitAll } from '@/misc/prelude/await-all.js';
import type { Packed } from '@/misc/json-schema.js';
import type { } from '@/models/Blocking.js';
import { publicChatMeta } from '@/misc/chat-game.js';
import { isSameConversation, replyIdOf, REPLY_TEXT_MAX, type ChatReplyPreview } from '@/misc/chat-reply.js';
import { bindThis } from '@/decorators.js';
import { IdService } from '@/core/IdService.js';
import { ChatStatusService } from '@/core/ChatStatusService.js';
import { UserEntityService } from './UserEntityService.js';
import { DriveFileEntityService } from './DriveFileEntityService.js';
import { In, MoreThan } from 'typeorm';

// 内緒の会話(24 時間で消える)のメッセージは secret を付けて、画面が背景色で見分けられるようにする
function packMeta(message: MiChatMessage, meId: string | undefined, { targets: replies, previews, quotes }: ReplyHint) {
	const replyId = replyIdOf(message.meta);
	const base = publicChatMeta(message.meta as any, meId);
	let meta = base;
	if (replyId != null) {
		const target = replies.get(replyId);
		const reply = target != null && isSameConversation(message, target) ? previews.get(replyId)! : { id: replyId, deleted: true };
		// じゃんけん・アンケートは公開用の形に作り直されるので、返信先はここで付け直す
		meta = { ...base, replyId, reply };
	}
	const statusId = statusIdOf(message.meta);
	if (statusId != null) {
		// 一言の中身は保存せず、生きている間だけ付ける。相手の一言でなければ出さない
		const quote = quotes.get(statusId);
		const visible = quote != null && quote.ownerId === message.toUserId && (meId === quote.ownerId || !quote.hiddenFrom.has(message.fromUserId));
		meta = { ...meta, statusQuote: visible ? quote.quote : { ownerId: message.toUserId!, deleted: true } };
	}
	return message.expiresAt != null && !message.isSystemMessage ? { ...meta, secret: true } : meta;
}

type StatusQuote = {
	ownerId: string;
	deleted: boolean;
	statusId?: string;
	name?: string;
	text?: string;
	expiresAt?: string;
	media?: { type: 'image' | 'video'; url: string } | null;
};

type ReplyHint = { targets: Map<string, MiChatMessage>; previews: Map<string, ChatReplyPreview>; quotes: Map<string, { ownerId: string; hiddenFrom: Set<string>; quote: StatusQuote }> };

function statusIdOf(meta: Record<string, any> | null | undefined): string | null {
	return typeof meta?.statusId === 'string' ? meta.statusId : null;
}

@Injectable()
export class ChatEntityService {
	constructor(
		@Inject(DI.chatMessagesRepository)
		private chatMessagesRepository: ChatMessagesRepository,

		@Inject(DI.chatRoomsRepository)
		private chatRoomsRepository: ChatRoomsRepository,

		@Inject(DI.chatRoomInvitationsRepository)
		private chatRoomInvitationsRepository: ChatRoomInvitationsRepository,

		@Inject(DI.chatRoomMembershipsRepository)
		private chatRoomMembershipsRepository: ChatRoomMembershipsRepository,

		private userEntityService: UserEntityService,
		private driveFileEntityService: DriveFileEntityService,
		private idService: IdService,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		@Inject(DI.chatStatusesRepository)
		private chatStatusesRepository: ChatStatusesRepository,

		private chatStatusService: ChatStatusService,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,
	) {
	}

	/** 引用する一言の中身。ブロック・相互フォローの解除・凍結のあとは、書いた側に中身を返さない */
	@bindThis
	private async packStatusQuotes(messages: MiChatMessage[]): Promise<ReplyHint['quotes']> {
		const ids = [...new Set(messages.map(m => statusIdOf(m.meta)).filter(x => x != null))];
		if (ids.length === 0) return new Map();

		const statuses = await this.chatStatusesRepository.findBy({ id: In(ids), expiresAt: MoreThan(new Date()) });
		const owners = new Map((await this.userEntityService.packMany([...new Set(statuses.map(s => s.userId))])).map(u => [u.id, u]));
		return new Map(await Promise.all(statuses.map(async (status): Promise<[string, { ownerId: string; hiddenFrom: Set<string>; quote: StatusQuote }]> => {
			const { text, expiresAt, media } = this.chatStatusService.pack(status);
			const owner = owners.get(status.userId);
			const repliers = [...new Set(messages.filter(m => statusIdOf(m.meta) === status.id && m.toUserId === status.userId).map(m => m.fromUserId))];
			const hiddenFrom = new Set<string>();
			for (const userId of repliers) {
				if (!await this.canStillSee(userId, status.userId)) hiddenFrom.add(userId);
			}
			return [status.id, { ownerId: status.userId, hiddenFrom, quote: { ownerId: status.userId, deleted: false, statusId: status.id, name: owner?.name ?? owner?.username, text, expiresAt, media } }];
		})));
	}

	@bindThis
	private async canStillSee(userId: string, ownerId: string): Promise<boolean> {
		const [gone, follows, blocks] = await Promise.all([
			this.usersRepository.exists({ where: [{ id: ownerId, isSuspended: true }, { id: ownerId, isDeleted: true }] }),
			this.followingsRepository.countBy([{ followerId: userId, followeeId: ownerId }, { followerId: ownerId, followeeId: userId }]),
			this.blockingsRepository.countBy([{ blockerId: userId, blockeeId: ownerId }, { blockerId: ownerId, blockeeId: userId }]),
		]);
		return !gone && follows === 2 && blocks === 0;
	}

	/** 返信先と引用の中身をまとめて用意する。消えたメッセージは入らない */
	@bindThis
	private async packReplies(messages: MiChatMessage[]): Promise<ReplyHint> {
		const quotes = await this.packStatusQuotes(messages);
		const ids = [...new Set(messages.map(m => replyIdOf(m.meta)).filter(x => x != null))];
		if (ids.length === 0) return { targets: new Map(), previews: new Map(), quotes };

		const targets = await this.chatMessagesRepository.find({
			where: { id: In(ids) },
			relations: { fromUser: true, file: true },
		});

		const previews = await Promise.all(targets.map(async (target): Promise<[string, ChatReplyPreview]> => {
			const targetMeta = target.meta as Record<string, any> | null;
			const secret = target.expiresAt != null;
			const stamp = targetMeta?.type === 'stamp';
			const file = !secret && target.file != null ? await this.driveFileEntityService.pack(target.file) : null;
			const image = file?.type.startsWith('image/') === true;
			return [target.id, {
				id: target.id,
				deleted: false,
				secret,
				fromUserId: target.fromUserId,
				name: target.fromUser!.name ?? target.fromUser!.username,
				kind: secret ? 'text' : stamp ? 'stamp' : image ? 'image' : file != null ? 'file' : 'text',
				text: secret || stamp ? null : target.text != null ? Array.from(target.text).slice(0, REPLY_TEXT_MAX).join('') : (file != null && !image ? file.name : null),
				emoji: !secret && stamp ? targetMeta!.emoji : null,
				thumbnailUrl: image && !file.isSensitive ? file.thumbnailUrl : null,
			}];
		}));

		return { targets: new Map(targets.map(t => [t.id, t])), previews: new Map(previews), quotes };
	}

	@bindThis
	public async packMessageDetailed(
		src: MiChatMessage['id'] | MiChatMessage,
		me?: { id: MiUser['id'] },
		options?: {
			_hint_?: {
				packedFiles?: Map<MiChatMessage['fileId'], Packed<'DriveFile'> | null>;
				packedUsers?: Map<MiChatMessage['id'], Packed<'UserLite'>>;
				packedRooms?: Map<MiChatMessage['toRoomId'], Packed<'ChatRoom'> | null>;
				replies?: ReplyHint;
			};
		},
	): Promise<Packed<'ChatMessage'>> {
		const packedUsers = options?._hint_?.packedUsers;
		const packedFiles = options?._hint_?.packedFiles;
		const packedRooms = options?._hint_?.packedRooms;

		const message = typeof src === 'object' ? src : await this.chatMessagesRepository.findOneByOrFail({ id: src });

		// userは削除されている可能性があるのでnull許容
		const reactions: { user: Packed<'UserLite'> | null; reaction: string; }[] = [];

		for (const record of message.reactions) {
			const [userId, reaction] = record.split('/');
			reactions.push({
				user: packedUsers?.get(userId) ?? (await this.userEntityService.pack(userId).catch(() => null)),
				reaction,
			});
		}

		const replies = options?._hint_?.replies ?? await this.packReplies([message]);

		return {
			id: message.id,
			createdAt: this.idService.parse(message.id).date.toISOString(),
			text: message.text,
			fromUserId: message.fromUserId,
			fromUser: packedUsers?.get(message.fromUserId) ?? (await this.userEntityService.pack(message.fromUser ?? message.fromUserId, me)),
			toUserId: message.toUserId,
			toUser: message.toUserId ? (packedUsers?.get(message.toUserId) ?? (await this.userEntityService.pack(message.toUser ?? message.toUserId, me))) : undefined,
			toRoomId: message.toRoomId,
			toRoom: message.toRoomId ? (packedRooms?.get(message.toRoomId) ?? (await this.packRoom(message.toRoom ?? message.toRoomId, me))) : undefined,
			fileId: message.fileId,
			file: message.fileId ? (packedFiles?.get(message.fileId) ?? (await this.driveFileEntityService.pack(message.file ?? message.fileId))) : null,
			reactions: reactions.filter((r): r is { user: Packed<'UserLite'>; reaction: string; } => r.user != null),
			reads: message.reads || [], // 既読ユーザーIDの配列
			isSystemMessage: message.isSystemMessage,
			meta: packMeta(message, me?.id, replies),
		};
	}

	@bindThis
	public async packMessagesDetailed(
		messages: MiChatMessage[],
		me: { id: MiUser['id'] },
	) {
		if (messages.length === 0) return [];

		const excludeMe = (x: MiUser | string) => {
			if (typeof x === 'string') {
				return x !== me.id;
			} else {
				return x.id !== me.id;
			}
		};

		const users = [
			...messages.map((m) => m.fromUser ?? m.fromUserId).filter(excludeMe),
			...messages.map((m) => m.toUser ?? m.toUserId).filter(x => x != null).filter(excludeMe),
		];

		const reactedUserIds = messages.flatMap(x => x.reactions.map(r => r.split('/')[0]));

		for (const reactedUserId of reactedUserIds) {
			if (!users.some(x => typeof x === 'string' ? x === reactedUserId : x.id === reactedUserId)) {
				users.push(reactedUserId);
			}
		}

		// TODO: packedUsersに削除されたユーザーもnullとして含める
		const replies = await this.packReplies(messages);
		const [packedUsers, packedFiles, packedRooms] = await Promise.all([
			this.userEntityService.packMany(users, me)
				.then(users => new Map(users.map(u => [u.id, u]))),
			this.driveFileEntityService.packMany(messages.map(m => m.file).filter(x => x != null))
				.then(files => new Map(files.map(f => [f.id, f]))),
			this.packRooms(messages.map(m => m.toRoom ?? m.toRoomId).filter(x => x != null), me)
				.then(rooms => new Map(rooms.map(r => [r.id, r]))),
		]);

		return Promise.all(messages.map(message => this.packMessageDetailed(message, me, { _hint_: { packedUsers, packedFiles, packedRooms, replies } })));
	}

	@bindThis
	public async packMessageLiteFor1on1(
		src: MiChatMessage['id'] | MiChatMessage,
		options?: {
			meId?: MiUser['id'];
			_hint_?: {
				packedFiles: Map<MiChatMessage['fileId'], Packed<'DriveFile'> | null>;
				replies: ReplyHint;
			};
		},
	): Promise<Packed<'ChatMessageLiteFor1on1'>> {
		const packedFiles = options?._hint_?.packedFiles;

		const message = typeof src === 'object' ? src : await this.chatMessagesRepository.findOneByOrFail({ id: src });

		const reactions: { reaction: string; }[] = [];

		for (const record of message.reactions) {
			const [, reaction] = record.split('/');
			reactions.push({
				reaction,
			});
		}

		const replies = options?._hint_?.replies ?? await this.packReplies([message]);

		return {
			id: message.id,
			createdAt: this.idService.parse(message.id).date.toISOString(),
			text: message.text,
			fromUserId: message.fromUserId,
			toUserId: message.toUserId!,
			fileId: message.fileId,
			file: message.fileId ? (packedFiles?.get(message.fileId) ?? (await this.driveFileEntityService.pack(message.file ?? message.fileId))) : null,
			reactions,
			reads: message.reads || [], // 既読ユーザーIDの配列
			isSystemMessage: message.isSystemMessage,
			isPinned: message.isPinned,
			meta: packMeta(message, options?.meId, replies),
		};
	}

	@bindThis
	public async packMessagesLiteFor1on1(
		messages: MiChatMessage[],
		meId?: MiUser['id'],
	) {
		if (messages.length === 0) return [];

		const replies = await this.packReplies(messages);
		const [packedFiles] = await Promise.all([
			this.driveFileEntityService.packMany(messages.map(m => m.file).filter(x => x != null))
				.then(files => new Map(files.map(f => [f.id, f]))),
		]);

		return Promise.all(messages.map(message => this.packMessageLiteFor1on1(message, { meId, _hint_: { packedFiles, replies } })));
	}

	@bindThis
	public async packMessageLiteForRoom(
		src: MiChatMessage['id'] | MiChatMessage,
		options?: {
			meId?: MiUser['id'];
			_hint_?: {
				packedFiles: Map<MiChatMessage['fileId'], Packed<'DriveFile'> | null>;
				packedUsers: Map<MiUser['id'], Packed<'UserLite'>>;
				replies: ReplyHint;
			};
		},
	): Promise<Packed<'ChatMessageLiteForRoom'>> {
		const packedFiles = options?._hint_?.packedFiles;
		const packedUsers = options?._hint_?.packedUsers;

		const message = typeof src === 'object' ? src : await this.chatMessagesRepository.findOneByOrFail({ id: src });

		// userは削除されている可能性があるのでnull許容
		const reactions: { user: Packed<'UserLite'> | null; reaction: string; }[] = [];

		for (const record of message.reactions) {
			const [userId, reaction] = record.split('/');
			reactions.push({
				user: packedUsers?.get(userId) ?? (await this.userEntityService.pack(userId).catch(() => null)),
				reaction,
			});
		}

		const replies = options?._hint_?.replies ?? await this.packReplies([message]);

		return {
			id: message.id,
			createdAt: this.idService.parse(message.id).date.toISOString(),
			text: message.text,
			fromUserId: message.fromUserId,
			fromUser: packedUsers?.get(message.fromUserId) ?? (await this.userEntityService.pack(message.fromUser ?? message.fromUserId)),
			toRoomId: message.toRoomId!,
			fileId: message.fileId,
			file: message.fileId ? (packedFiles?.get(message.fileId) ?? (await this.driveFileEntityService.pack(message.file ?? message.fileId))) : null,
			reactions: reactions.filter((r): r is { user: Packed<'UserLite'>; reaction: string; } => r.user != null),
			reads: message.reads || [], // 既読ユーザーIDの配列
			isSystemMessage: message.isSystemMessage,
			isPinned: message.isPinned,
			meta: packMeta(message, options?.meId, replies),
		};
	}

	@bindThis
	public async packMessagesLiteForRoom(
		messages: MiChatMessage[],
		meId?: MiUser['id'],
	) {
		if (messages.length === 0) return [];

		const users = messages.map(x => x.fromUser ?? x.fromUserId);
		const reactedUserIds = messages.flatMap(x => x.reactions.map(r => r.split('/')[0]));

		for (const reactedUserId of reactedUserIds) {
			if (!users.some(x => typeof x === 'string' ? x === reactedUserId : x.id === reactedUserId)) {
				users.push(reactedUserId);
			}
		}

		const replies = await this.packReplies(messages);
		const [packedUsers, packedFiles] = await Promise.all([
			this.userEntityService.packMany(users)
				.then(users => new Map(users.map(u => [u.id, u]))),
			this.driveFileEntityService.packMany(messages.map(m => m.file).filter(x => x != null))
				.then(files => new Map(files.map(f => [f.id, f]))),
		]);

		return Promise.all(messages.map(message => this.packMessageLiteForRoom(message, { meId, _hint_: { packedFiles, packedUsers, replies } })));
	}

	@bindThis
	public async packRoom(
		src: MiChatRoom['id'] | MiChatRoom,
		me?: { id: MiUser['id'] },
		options?: {
			_hint_?: {
				packedOwners: Map<MiChatRoom['id'], Packed<'UserLite'>>;
				myMemberships?: Map<MiChatRoom['id'], MiChatRoomMembership | null | undefined>;
				myInvitations?: Map<MiChatRoom['id'], MiChatRoomInvitation | null | undefined>;
				icons?: Map<MiDriveFile['id'], MiDriveFile>;
			};
		},
	): Promise<Packed<'ChatRoom'>> {
		const room = typeof src === 'object' ? src : await this.chatRoomsRepository.findOneByOrFail({ id: src });

		const membership = me && me.id !== room.ownerId ? (options?._hint_?.myMemberships?.get(room.id) ?? (await this.chatRoomMembershipsRepository.findOneBy({ roomId: room.id, userId: me.id }))) : null;
		const invitation = me && me.id !== room.ownerId ? (options?._hint_?.myInvitations?.get(room.id) ?? (await this.chatRoomInvitationsRepository.findOneBy({ roomId: room.id, userId: me.id }))) : null;

		const icon = room.iconId == null ? null : options?._hint_?.icons ? options._hint_.icons.get(room.iconId) ?? null : await this.driveFilesRepository.findOneBy({ id: room.iconId });

		return {
			id: room.id,
			createdAt: this.idService.parse(room.id).date.toISOString(),
			name: room.name,
			// 後からセンシティブにされた画像は出さない
			iconUrl: icon != null && !icon.isSensitive ? this.driveFileEntityService.getPublicUrl(icon, 'avatar') : null,
			description: room.description,
			ownerId: room.ownerId,
			owner: options?._hint_?.packedOwners.get(room.ownerId) ?? (await this.userEntityService.pack(room.owner ?? room.ownerId, me)),
			isMuted: membership != null ? membership.isMuted : false,
			invitationExists: invitation != null,
			isSecretMessageMode: room.isSecretMessageMode,
		};
	}

	@bindThis
	public async packRooms(
		rooms: (MiChatRoom | MiChatRoom['id'])[],
		me: { id: MiUser['id'] },
	) {
		if (rooms.length === 0) return [];

		const _rooms = rooms.filter((room): room is MiChatRoom => typeof room !== 'string');
		if (_rooms.length !== rooms.length) {
			_rooms.push(
				...(await this.chatRoomsRepository.find({
					where: {
						id: In(rooms.filter((room): room is string => typeof room === 'string')),
					},
					relations: { owner: true },
				})),
			);
		}

		const owners = _rooms.map(x => x.owner ?? x.ownerId);

		const iconIds = _rooms.map(x => x.iconId).filter(x => x != null);

		const [icons, packedOwners, myMemberships, myInvitations] = await Promise.all([
			(iconIds.length > 0 ? this.driveFilesRepository.findBy({ id: In(iconIds) }) : Promise.resolve([]))
				.then(files => new Map(files.map(f => [f.id, f]))),
			this.userEntityService.packMany(owners, me)
				.then(users => new Map(users.map(u => [u.id, u]))),
			this.chatRoomMembershipsRepository.find({
				where: {
					roomId: In(_rooms.map(x => x.id)),
					userId: me.id,
				},
			}).then(memberships => new Map(_rooms.map(r => [r.id, memberships.find(m => m.roomId === r.id)]))),
			this.chatRoomInvitationsRepository.find({
				where: {
					roomId: In(_rooms.map(x => x.id)),
					userId: me.id,
				},
			}).then(invitations => new Map(_rooms.map(r => [r.id, invitations.find(i => i.roomId === r.id)]))),
		]);

		return Promise.all(_rooms.map(room => this.packRoom(room, me, { _hint_: { icons, packedOwners, myMemberships, myInvitations } })));
	}

	@bindThis
	public async packRoomInvitation(
		src: MiChatRoomInvitation['id'] | MiChatRoomInvitation,
		me: { id: MiUser['id'] },
		options?: {
			_hint_?: {
				packedRooms: Map<MiChatRoomInvitation['roomId'], Packed<'ChatRoom'>>;
				packedUsers: Map<MiChatRoomInvitation['id'], Packed<'UserLite'>>;
			};
		},
	): Promise<Packed<'ChatRoomInvitation'>> {
		const invitation = typeof src === 'object' ? src : await this.chatRoomInvitationsRepository.findOneByOrFail({ id: src });

		return {
			id: invitation.id,
			createdAt: this.idService.parse(invitation.id).date.toISOString(),
			roomId: invitation.roomId,
			room: options?._hint_?.packedRooms.get(invitation.roomId) ?? (await this.packRoom(invitation.room ?? invitation.roomId, me)),
			userId: invitation.userId,
			user: options?._hint_?.packedUsers.get(invitation.userId) ?? (await this.userEntityService.pack(invitation.user ?? invitation.userId, me)),
		};
	}

	@bindThis
	public async packRoomInvitations(
		invitations: MiChatRoomInvitation[],
		me: { id: MiUser['id'] },
	) {
		if (invitations.length === 0) return [];

		return Promise.all(invitations.map(invitation => this.packRoomInvitation(invitation, me)));
	}

	@bindThis
	public async packRoomMembership(
		src: MiChatRoomMembership['id'] | MiChatRoomMembership,
		me: { id: MiUser['id'] },
		options?: {
			populateUser?: boolean;
			populateRoom?: boolean;
			_hint_?: {
				packedRooms: Map<MiChatRoomMembership['roomId'], Packed<'ChatRoom'>>;
				packedUsers: Map<MiChatRoomMembership['id'], Packed<'UserLite'>>;
			};
		},
	): Promise<Packed<'ChatRoomMembership'>> {
		const membership = typeof src === 'object' ? src : await this.chatRoomMembershipsRepository.findOneByOrFail({ id: src });

		return {
			id: membership.id,
			createdAt: this.idService.parse(membership.id).date.toISOString(),
			userId: membership.userId,
			user: options?.populateUser ? (options._hint_?.packedUsers.get(membership.userId) ?? (await this.userEntityService.pack(membership.user ?? membership.userId, me))) : undefined,
			roomId: membership.roomId,
			room: options?.populateRoom ? (options._hint_?.packedRooms.get(membership.roomId) ?? (await this.packRoom(membership.room ?? membership.roomId, me))) : undefined,
		};
	}

	@bindThis
	public async packRoomMemberships(
		memberships: MiChatRoomMembership[],
		me: { id: MiUser['id'] },
		options: {
			populateUser?: boolean;
			populateRoom?: boolean;
		} = {},
	) {
		if (memberships.length === 0) return [];

		const users = memberships.map(x => x.user ?? x.userId);
		const rooms = memberships.map(x => x.room ?? x.roomId);

		const [packedUsers, packedRooms] = await Promise.all([
			this.userEntityService.packMany(users, me)
				.then(users => new Map(users.map(u => [u.id, u]))),
			this.packRooms(rooms, me)
				.then(rooms => new Map(rooms.map(r => [r.id, r]))),
		]);

		return Promise.all(memberships.map(membership => this.packRoomMembership(membership, me, { ...options, _hint_: { packedUsers, packedRooms } })));
	}
}
