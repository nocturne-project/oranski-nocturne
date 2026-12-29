/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Entity, Index, JoinColumn, Column, ManyToOne, PrimaryColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';

/** 利用規約とガイドラインの版。下書きは publishedAt が null の 1 件だけ */
@Entity('terms_version')
export class MiTermsVersion {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_terms_version_id' })
	public id: string;

	@Index('IDX_terms_version_version', { unique: true })
	@Column('integer')
	public version: number;

	@Column('text')
	public termsBody: string;

	@Column('text', { default: '' })
	public guidelineBody: string;

	/** 利用者に見せる要約(1 行 1 項目) */
	@Column('text', { default: '' })
	public summary: string;

	@Column('timestamp with time zone', { nullable: true })
	public publishedAt: Date | null;

	@Column('boolean', { default: true })
	public requireConsent: boolean;
}

@Entity('terms_consent')
export class MiTermsConsent {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_terms_consent' })
	public userId: MiUser['id'];

	@PrimaryColumn('integer', { primaryKeyConstraintName: 'PK_terms_consent' })
	public version: number;

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_terms_consent_userId' })
	public user: MiUser | null;

	@Column('timestamp with time zone')
	public agreedAt: Date;
}

/** 運営が指定した、再同意の対象外のアカウント(ボットなど) */
@Entity('terms_exempt_user')
export class MiTermsExemptUser {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_terms_exempt_user_userId' })
	public userId: MiUser['id'];

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_terms_exempt_user_userId' })
	public user: MiUser | null;

	@Column('timestamp with time zone')
	public createdAt: Date;
}
