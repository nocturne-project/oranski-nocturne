/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Entity, Index, JoinColumn, Column, ManyToOne, PrimaryColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';

export const playlistVisibilities = ['private', 'followers', 'mutual', 'public'] as const;
export type PlaylistVisibility = typeof playlistVisibilities[number];

@Entity('playlist')
export class MiPlaylist {
	@PrimaryColumn(id())
	public id: string;

	@Index()
	@Column(id())
	public userId: MiUser['id'];

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn()
	public user: MiUser | null;

	@Column('varchar', { length: 100 })
	public name: string;

	@Column('varchar', { length: 16, default: 'private' })
	public visibility: PlaylistVisibility;
}
