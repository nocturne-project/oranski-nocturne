/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { bindThis } from '@/decorators.js';
import type Logger from '@/logger.js';
import { LoggerService } from '@/core/LoggerService.js';
import { HttpRequestService } from '@/core/HttpRequestService.js';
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
		loggerService: LoggerService,
	) {
		this.logger = loggerService.getLogger('cloudflare-purge');
	}

	/** 失敗しても呼び出し元は止めない */
	@bindThis
	public async purge(urls: string[]): Promise<void> {
		const token = process.env.MISSKEY_CLOUDFLARE_PURGE_TOKEN;
		const zone = process.env.MISSKEY_CLOUDFLARE_ZONE_ID;
		if (urls.length === 0) return;
		if (!token || !zone) {
			this.logger.info(`skip purge (not configured): ${urls.length} urls`);
			return;
		}

		// ブラウザの読み込みは Origin の有無で別の控えになるので、両方消す
		const files = urls.flatMap(url => [url, { url, headers: { Origin: this.config.url } }]);

		for (let i = 0; i < files.length; i += 30) {
			try {
				await this.httpRequestService.send(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zone)}/purge_cache`, {
					method: 'POST',
					headers: {
						Authorization: `Bearer ${token}`,
						'Content-Type': 'application/json',
					},
					body: JSON.stringify({ files: files.slice(i, i + 30) }),
				});
			} catch (err) {
				this.logger.warn(`failed to purge: ${(err as Error).message}`);
			}
		}
	}
}
