/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { PrimaryColumn, Entity, Index, Column } from 'typeorm';
import { id } from './util/id.js';
import type { MiDriveFile } from './DriveFile.js';
import type { MiPlaylistItem } from './PlaylistItem.js';

/** ゴミ箱に入れる前にそのファイルを指していた所。復元で戻す */
export type DriveTrashRefs = {
	avatarUsers: { id: string; url: string | null }[];
	bannerUsers: { id: string; url: string | null }[];
	channelIds: string[];
	chatRoomIds: string[];
	chatProfileUserIds: string[];
	chatMessageIds: string[];
	pageIds: string[];
	playlistItems: Pick<MiPlaylistItem, 'id' | 'playlistId' | 'noteId' | 'fileId' | 'position'>[];
	originalEmojiIds: string[];
	originalEmojiUrl: string;
	publicEmojiIds: string[];
	publicEmojiUrl: string;
};

/**
 * ドライブのゴミ箱。drive_file の行はここへ移す(drive_file を読む側には、消したのと同じに見える)
 */
@Entity('drive_file_trash')
export class MiDriveTrashFile {
	/** 元の drive_file の ID */
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_drive_file_trash_id' })
	public id: string;

	@Index('IDX_drive_file_trash_userId')
	@Column(id())
	public userId: string;

	@Index('IDX_drive_file_trash_deletedAt')
	@Column('timestamp with time zone')
	public deletedAt: Date;

	@Column('integer')
	public size: number;

	@Index('IDX_drive_file_trash_accessKey', { unique: true })
	@Column('varchar', { length: 256 })
	public accessKey: string;

	@Index('IDX_drive_file_trash_thumbnailAccessKey', { unique: true })
	@Column('varchar', { length: 256, nullable: true })
	public thumbnailAccessKey: string | null;

	@Index('IDX_drive_file_trash_webpublicAccessKey', { unique: true })
	@Column('varchar', { length: 256, nullable: true })
	public webpublicAccessKey: string | null;

	/** drive_file の行そのもの */
	@Column('jsonb')
	public data: MiDriveFile;

	@Column('jsonb')
	public refs: DriveTrashRefs;
}
