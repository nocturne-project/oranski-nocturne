/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Entity, Index, JoinColumn, Column, ManyToOne, PrimaryColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiNote } from './Note.js';
import { MiDriveFile } from './DriveFile.js';
import { MiPlaylist } from './Playlist.js';

@Entity('playlist_item')
@Index(['playlistId', 'noteId', 'fileId'], { unique: true })
export class MiPlaylistItem {
	@PrimaryColumn(id())
	public id: string;

	@Index()
	@Column(id())
	public playlistId: MiPlaylist['id'];

	@ManyToOne(() => MiPlaylist, { onDelete: 'CASCADE' })
	@JoinColumn()
	public playlist: MiPlaylist | null;

	@Index()
	@Column(id())
	public noteId: MiNote['id'];

	@ManyToOne(() => MiNote, { onDelete: 'CASCADE' })
	@JoinColumn()
	public note: MiNote | null;

	@Index()
	@Column(id())
	public fileId: MiDriveFile['id'];

	@ManyToOne(() => MiDriveFile, { onDelete: 'CASCADE' })
	@JoinColumn()
	public file: MiDriveFile | null;

	@Column('integer')
	public position: number;
}
