/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { bindThis } from '@/decorators.js';
import type Logger from '@/logger.js';
import { LoggerService } from '@/core/LoggerService.js';
import { HttpRequestService } from '@/core/HttpRequestService.js';
import { QueueService } from '@/core/QueueService.js';
import { DI } from '@/di-symbols.js';
import type { Config } from '@/config.js';

/**
 * Cloudflare のエッジに残った画像を消す。
 * MISSKEY_CLOUDFLARE_PURGE_TOKEN と MISSKEY_CLOUDFLARE_ZONE_ID が無ければ何もしない
 */
@Injectable()
export class CloudflarePurgeService {
	private logger: Logger;

	constructor(
		@Inject(DI.config)
		private config: Config,

		private httpRequestService: HttpRequestService,
		private queueService: QueueService,
		loggerService: LoggerService,
	) {
		this.logger = loggerService.getLogger('cloudflare-purge');
	}

	private credentials(): { token: string; zone: string } | null {
		const token = process.env.MISSKEY_CLOUDFLARE_PURGE_TOKEN?.trim();
		const zone = process.env.MISSKEY_CLOUDFLARE_ZONE_ID?.trim();
		return token && zone ? { token, zone } : null;
	}

	/** ジョブに積む(失敗は再試行する)。呼び出し元は止めない */
	@bindThis
	public async purge(urls: string[]): Promise<void> {
		if (urls.length === 0) return;
		if (this.credentials() == null) {
			this.logger.info(`skip purge (not configured): ${urls.length} urls`);
			return;
		}

		try {
			// Origin の有無の 2 通りで 30 件までになるように分ける
			for (let i = 0; i < urls.length; i += 15) {
				await this.queueService.createCloudflarePurgeJob(urls.slice(i, i + 15));
			}
		} catch (err) {
			this.logger.warn(`failed to queue purge: ${(err as Error).message}`);
		}
	}

	/** ジョブの中身。失敗は投げる */
	@bindThis
	public async send(urls: string[]): Promise<void> {
		const credentials = this.credentials();
		if (credentials == null) return;

		// ブラウザの読み込みは Origin の有無で別の控えになるので、両方消す
		const files = urls.flatMap(url => [url, { url, headers: { Origin: this.config.url } }]);

		try {
			await this.httpRequestService.send(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(credentials.zone)}/purge_cache`, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${credentials.token}`,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({ files }),
			});
		} catch (err) {
			this.logger.warn(`failed to purge ${urls.length} urls: ${(err as Error).message}`);
			throw err;
		}
	}
}
