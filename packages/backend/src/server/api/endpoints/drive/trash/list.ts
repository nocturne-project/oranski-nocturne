/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DriveTrashService } from '@/core/DriveTrashService.js';
import { DriveTrashFileEntityService, packedDriveTrashFileSchema } from '@/core/entities/DriveTrashFileEntityService.js';

export const meta = {
	tags: ['drive'],

	requireCredential: true,

	kind: 'read:drive',

	res: {
		type: 'array',
		optional: false, nullable: false,
		items: packedDriveTrashFileSchema,
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
		offset: { type: 'integer', minimum: 0, default: 0 },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private driveTrashFileEntityService: DriveTrashFileEntityService,
		private driveTrashService: DriveTrashService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const rows = await this.driveTrashService.list(me.id, ps.limit, ps.offset);
			return rows.map(row => this.driveTrashFileEntityService.pack(row));
		});
	}
}
