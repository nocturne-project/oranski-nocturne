/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { bindThis } from '@/decorators.js';
import type { MiDriveTrashFile } from '@/models/DriveTrashFile.js';
import { DriveTrashService, driveTrashExpiresAt } from '@/core/DriveTrashService.js';
import { isMimeImage } from '@/misc/is-mime-image.js';

export const packedDriveTrashFileSchema = {
	type: 'object',
	properties: {
		id: { type: 'string', optional: false, nullable: false, format: 'misskey:id' },
		name: { type: 'string', optional: false, nullable: false },
		type: { type: 'string', optional: false, nullable: false },
		size: { type: 'number', optional: false, nullable: false },
		comment: { type: 'string', optional: false, nullable: true },
		isSensitive: { type: 'boolean', optional: false, nullable: false },
		url: { type: 'string', optional: false, nullable: false },
		thumbnailUrl: { type: 'string', optional: false, nullable: true },
		deletedAt: { type: 'string', optional: false, nullable: false, format: 'date-time' },
		expiresAt: { type: 'string', optional: false, nullable: false, format: 'date-time' },
	},
} as const;

@Injectable()
export class DriveTrashFileEntityService {
	constructor(
		private driveTrashService: DriveTrashService,
	) {}

	@bindThis
	public pack(row: MiDriveTrashFile) {
		// 縮小画像の無い小さい画像は、元の画像を出す
		const thumbnailKey = row.thumbnailAccessKey ?? (isMimeImage(row.data.type, 'safe-file') && row.data.type.startsWith('image/') ? row.accessKey : null);

		return {
			id: row.id,
			name: row.data.name,
			type: row.data.type,
			size: row.size,
			comment: row.data.comment,
			isSensitive: row.data.isSensitive,
			url: this.driveTrashService.trashUrl(row.webpublicAccessKey ?? row.accessKey),
			thumbnailUrl: thumbnailKey ? this.driveTrashService.trashUrl(thumbnailKey) : null,
			deletedAt: row.deletedAt.toISOString(),
			expiresAt: driveTrashExpiresAt(row.deletedAt).toISOString(),
		};
	}
}
