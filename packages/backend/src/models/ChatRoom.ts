/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, Index, JoinColumn, Column, ManyToOne } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';
import { MiDriveFile } from './DriveFile.js';

@Entity('chat_room')
export class MiChatRoom {
	@PrimaryColumn(id())
	public id: string;

	@Column('varchar', {
		length: 256,
	})
	public name: string;

	@Index()
	@Column({
		...id(),
	})
	public ownerId: MiUser['id'];

	@ManyToOne(() => MiUser, {
		onDelete: 'CASCADE',
	})
	@JoinColumn()
	public owner: MiUser | null;

	// オーナーが設定するグループのアイコン(オーナー本人の Drive の画像)
	@Index()
	@Column({
		...id(), nullable: true,
	})
	public iconId: MiDriveFile['id'] | null;

	@ManyToOne(() => MiDriveFile, {
		onDelete: 'SET NULL',
	})
	@JoinColumn()
	public icon: MiDriveFile | null;

	@Column('varchar', {
		length: 2048, default: '',
	})
	public description: string;

	@Column('boolean', {
		default: false,
	})
	public isArchived: boolean;

	@Column('boolean', {
		default: false,
	})
	public isSecretMessageMode: boolean;

	// 使っていない(ピン留めは chat_message.isPinned に移した)。以前の値を残すために列は置いておく
	@Column({
		...id(), nullable: true,
	})
	public pinnedMessageId: string | null;

	// Redis→DB退避用のキャンバスデータ（アイドル1時間超で退避）
	@Column('jsonb', {
		nullable: true,
		default: null,
		comment: 'Canvas strokes data archived from Redis',
	})
	public canvasStrokes: object[] | null;

	// Redis→DB退避用のマージ済み画像（レイヤーごとのbase64）
	@Column('jsonb', {
		nullable: true,
		default: null,
		comment: 'Merged canvas images archived from Redis (per layer base64)',
	})
	public canvasMergedImages: object | null;

	@Column('timestamp with time zone', {
		default: () => 'CURRENT_TIMESTAMP',
	})
	public createdAt: Date;

	@Column('timestamp with time zone', {
		default: () => 'CURRENT_TIMESTAMP',
	})
	public updatedAt: Date;
}
