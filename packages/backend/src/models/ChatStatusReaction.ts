/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiChatStatus } from './ChatStatus.js';
import { MiUser } from './User.js';

/** 一言へのリアクション(1 人 1 つ)。一言か利用者が消えると一緒に消える */
@Entity('chat_status_reaction')
export class MiChatStatusReaction {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_chat_status_reaction' })
	public statusId: string;

	@Index('IDX_chat_status_reaction_userId')
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_chat_status_reaction' })
	public userId: string;

	@ManyToOne(() => MiChatStatus, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'statusId', foreignKeyConstraintName: 'FK_chat_status_reaction_statusId' })
	public status?: MiChatStatus | null;

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_chat_status_reaction_userId' })
	public user?: MiUser | null;

	@Column('varchar', { length: 260 })
	public reaction: string;
}
