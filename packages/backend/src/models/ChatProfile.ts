/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, JoinColumn, Column, ManyToOne } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';
import { MiDriveFile } from './DriveFile.js';

@Entity('chat_profile')
export class MiChatProfile {
	@PrimaryColumn(id())
	public userId: MiUser['id'];

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'userId' })
	public user: MiUser | null;

	@Column('varchar', { length: 64, nullable: true })
	public name: string | null;

	@Column('varchar', { length: 512, default: '' })
	public bio: string;

	@Column({ ...id(), nullable: true })
	public coverFileId: MiDriveFile['id'] | null;

	@ManyToOne(() => MiDriveFile, { onDelete: 'SET NULL' })
	@JoinColumn({ name: 'coverFileId' })
	public coverFile: MiDriveFile | null;

	@Column('varchar', { length: 30, default: '' })
	public statusText: string;

	@Column('timestamp with time zone', { nullable: true })
	public statusExpiresAt: Date | null;
}
