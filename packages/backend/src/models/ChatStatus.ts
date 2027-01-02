/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, Column, Index } from 'typeorm';
import { id } from './util/id.js';

/**
 * チャットの一言(1 件 1 行)。24 時間で、写真・動画のファイルごと消す。ファイルはドライブに入れない。
 * 退会でユーザーの行が消えてもファイルが残らないように、user への外部キーは張らない
 * (行を見て、定期ジョブがファイルを消す)。
 */
@Entity('chat_status')
export class MiChatStatus {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_chat_status_id' })
	public id: string;

	@Index('IDX_chat_status_userId')
	@Column(id())
	public userId: string;

	@Column('varchar', { length: 30 })
	public text: string;

	@Index('IDX_chat_status_accessKey', { unique: true })
	@Column('varchar', { length: 64, nullable: true })
	public accessKey: string | null;

	@Column('varchar', { length: 8, nullable: true })
	public type: 'image' | 'video' | null;

	@Column('integer', { default: 0 })
	public size: number;

	@Index('IDX_chat_status_expiresAt')
	@Column('timestamp with time zone')
	public expiresAt: Date;
}
