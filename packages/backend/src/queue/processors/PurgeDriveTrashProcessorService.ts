/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import type Logger from '@/logger.js';
import { bindThis } from '@/decorators.js';
import { DriveTrashService } from '@/core/DriveTrashService.js';
import { QueueLoggerService } from '../QueueLoggerService.js';

@Injectable()
export class PurgeDriveTrashProcessorService {
	private logger: Logger;

	constructor(
		private driveTrashService: DriveTrashService,
		private queueLoggerService: QueueLoggerService,
	) {
		this.logger = this.queueLoggerService.logger.createSubLogger('purge-drive-trash');
	}

	@bindThis
	public async process(): Promise<void> {
		const count = await this.driveTrashService.purgeExpired();
		this.logger.succ(`Purged ${count} expired files from drive trash`);
	}
}
