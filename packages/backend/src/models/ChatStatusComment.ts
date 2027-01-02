/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, Index, ManyToOne, JoinColumn, Column } from 'typeorm';
import { id } from './util/id.js';
import { MiChatStatus } from './ChatStatus.js';
import { MiChatMessage } from './ChatMessage.js';
import { MiUser } from './User.js';

/** 一言へのコメント。本文はチャットのメッセージ側にあり、ここは結び付きだけを持つ */
@Entity('chat_status_comment')
export class MiChatStatusComment {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_chat_status_comment_messageId' })
	public messageId: string;

	@Index('IDX_chat_status_comment_statusId')
	@Column(id())
	public statusId: string;

	@Index('IDX_chat_status_comment_userId')
	@Column(id())
	public userId: string;

	@ManyToOne(() => MiChatMessage, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'messageId', foreignKeyConstraintName: 'FK_chat_status_comment_messageId' })
	public message?: MiChatMessage | null;

	@ManyToOne(() => MiChatStatus, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'statusId', foreignKeyConstraintName: 'FK_chat_status_comment_statusId' })
	public status?: MiChatStatus | null;

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_chat_status_comment_userId' })
	public user?: MiUser | null;
}
