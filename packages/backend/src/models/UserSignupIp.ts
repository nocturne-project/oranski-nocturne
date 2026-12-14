/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Entity, Column, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';

// /api/signup 時点の IP。user_ip には入れない(user_ip が無いアカウントを前提にした監視があるため)。
// 保持期間は user_ip と同じ 90 日(CleanProcessorService)。モデレーターの admin/show-user でのみ返す。
@Entity('user_signup_ip')
export class MiUserSignupIp {
	@PrimaryColumn(id())
	public userId: MiUser['id'];

	@ManyToOne(() => MiUser, {
		onDelete: 'CASCADE',
	})
	@JoinColumn()
	public user: MiUser | null;

	@Column('timestamp with time zone', {
	})
	public createdAt: Date;

	@Column('varchar', {
		length: 128,
	})
	public ip: string;
}
