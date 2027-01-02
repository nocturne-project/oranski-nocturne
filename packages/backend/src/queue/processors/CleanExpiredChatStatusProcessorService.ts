/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { ChatStatusService } from '@/core/ChatStatusService.js';
import { bindThis } from '@/decorators.js';
import type Logger from '@/logger.js';
import { QueueLoggerService } from '../QueueLoggerService.js';

@Injectable()
export class CleanExpiredChatStatusProcessorService {
	private logger: Logger;

	constructor(
		private chatStatusService: ChatStatusService,
		private queueLoggerService: QueueLoggerService,
	) {
		this.logger = this.queueLoggerService.logger.createSubLogger('clean-expired-chat-status-media');
	}

	@bindThis
	public async process(): Promise<{ deletedCount: number }> {
		const deletedCount = await this.chatStatusService.cleanup();
		if (deletedCount > 0) this.logger.succ(`Cleaned ${deletedCount} chat status media`);
		return { deletedCount };
	}
}
