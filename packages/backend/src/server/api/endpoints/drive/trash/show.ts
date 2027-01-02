/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DriveTrashService } from '@/core/DriveTrashService.js';
import { DriveTrashFileEntityService, packedDriveTrashFileSchema } from '@/core/entities/DriveTrashFileEntityService.js';
import { ApiError } from '../../../error.js';

export const meta = {
	tags: ['drive'],

	requireCredential: true,

	kind: 'read:drive',

	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			...packedDriveTrashFileSchema.properties,
			attachedNotesCount: { type: 'number', optional: false, nullable: false },
		},
	},

	errors: {
		noSuchFile: {
			message: 'No such file.',
			code: 'NO_SUCH_FILE',
			id: '3f0c2a51-8d5e-4b0a-9a57-6c3f1d2e7b91',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		fileId: { type: 'string', format: 'misskey:id' },
	},
	required: ['fileId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private driveTrashFileEntityService: DriveTrashFileEntityService,
		private driveTrashService: DriveTrashService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const row = await this.driveTrashService.findOne(me.id, ps.fileId);
			if (row == null) throw new ApiError(meta.errors.noSuchFile);

			return {
				...this.driveTrashFileEntityService.pack(row),
				attachedNotesCount: await this.driveTrashService.attachedNotesCount(me.id, row.id),
			};
		});
	}
}
