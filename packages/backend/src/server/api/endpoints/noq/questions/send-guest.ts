/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import * as Redis from 'ioredis';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { NoqUserSettingsRepository, UsersRepository, MiMeta } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { NoqestionService } from '@/core/NoqestionService.js';
import { CaptchaService } from '@/core/CaptchaService.js';
import { noqCardDesigns } from '@/models/NoqQuestion.js';
import { getIpHash } from '@/misc/get-ip-hash.js';
import { ApiError } from '@/server/api/error.js';

/**
 * noq/questions/send-guest
 * ログインしていない人からの質問を受け付ける
 * - 受け取る側がスイッチをオンにしているときだけ
 * - IP は DB・ログに残さない。回数制限の Redis の鍵は塩つき HMAC にする
 */
export const meta = {
	tags: ['noq'],

	requireCredential: false,

	errors: {
		guestOnly: {
			message: 'This endpoint is only for visitors who are not signed in.',
			code: 'GUEST_ONLY',
			id: 'c6a1f0d2-0001-4001-8001-000000000001',
		},
		guestNotAccepted: {
			message: 'Target user does not accept questions from visitors.',
			code: 'GUEST_QUESTIONS_NOT_ACCEPTED',
			id: 'c6a1f0d2-0001-4001-8001-000000000002',
		},
		emptyText: {
			message: 'Question is empty.',
			code: 'EMPTY_TEXT',
			id: 'c6a1f0d2-0001-4001-8001-000000000003',
		},
		containsNgWord: {
			message: 'Your question contains NG words.',
			code: 'CONTAINS_NG_WORD',
			id: 'c6a1f0d2-0001-4001-8001-000000000004',
		},
		captchaFailed: {
			message: 'CAPTCHA verification failed.',
			code: 'CAPTCHA_FAILED',
			id: 'c6a1f0d2-0001-4001-8001-000000000005',
		},
		rateLimitExceeded: {
			message: 'Rate limit exceeded. Please try again later.',
			code: 'RATE_LIMIT_EXCEEDED',
			id: 'c6a1f0d2-0001-4001-8001-000000000006',
			httpStatusCode: 429,
		},
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			id: {
				type: 'string',
				optional: false, nullable: false,
				format: 'id',
			},
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		recipientId: { type: 'string', format: 'misskey:id' },
		text: { type: 'string', minLength: 1, maxLength: 3000 },
		isNoReplyRequested: { type: 'boolean', default: false },
		cardDesign: { type: 'string', enum: noqCardDesigns, default: 'default' },
		'hcaptcha-response': { type: 'string', nullable: true },
		'm-captcha-response': { type: 'string', nullable: true },
		'g-recaptcha-response': { type: 'string', nullable: true },
		'turnstile-response': { type: 'string', nullable: true },
		'testcaptcha-response': { type: 'string', nullable: true },
	},
	required: ['recipientId', 'text'],
} as const;

const WINDOW_SECONDS = 60 * 60;
const MAX_PER_IP = 5;
const MAX_PER_RECIPIENT = 30;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.meta)
		private serverSettings: MiMeta,

		@Inject(DI.redis)
		private redisClient: Redis.Redis,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.noqUserSettingsRepository)
		private noqUserSettingsRepository: NoqUserSettingsRepository,

		private noqestionService: NoqestionService,
		private captchaService: CaptchaService,
	) {
		super(meta, paramDef, async (ps, me, token, file, cleanup, ip) => {
			// ログイン中の利用者は通常の送信を使う(ブロック・ミュートを避ける抜け道にしない)
			if (me != null) throw new ApiError(meta.errors.guestOnly);

			const recipient = await this.usersRepository.findOneBy({ id: ps.recipientId });
			const setting = await this.noqUserSettingsRepository.findOneBy({ userId: ps.recipientId });
			if (recipient == null || recipient.host != null || recipient.isSuspended || recipient.isDeleted
				|| setting == null || !this.noqestionService.acceptsGuest(setting)) {
				throw new ApiError(meta.errors.guestNotAccepted);
			}

			if (ps.text.trim() === '') throw new ApiError(meta.errors.emptyText);
			if (this.noqestionService.containsNgWordFor(ps.text, setting)) throw new ApiError(meta.errors.containsNgWord);

			// IP ごとの制限は captcha より先に掛け、外部への確認の連打も抑える
			if (ip == null || !await this.consume(`ip:${await this.hashIp(ip)}`, MAX_PER_IP)) {
				throw new ApiError(meta.errors.rateLimitExceeded);
			}

			try {
				await this.verifyCaptcha(ps);
			} catch {
				throw new ApiError(meta.errors.captchaFailed);
			}

			// 受信者ごとの制限は、検査を通った質問だけを数える
			if (!await this.consume(`to:${recipient.id}`, MAX_PER_RECIPIENT)) {
				throw new ApiError(meta.errors.rateLimitExceeded);
			}

			const question = await this.noqestionService.sendGuestQuestion({
				recipientId: recipient.id,
				text: ps.text,
				isNoReplyRequested: ps.isNoReplyRequested,
				cardDesign: ps.cardDesign,
			});

			return { id: question.id };
		});
	}

	private async hashIp(ip: string): Promise<string> {
		// 塩は Redis に置き 1 日で入れ替える(web の複数の Pod で共有する)
		const saltKey = 'noq:guest:salt';
		await this.redisClient.set(saltKey, randomBytes(32).toString('hex'), 'EX', 60 * 60 * 24, 'NX');
		const salt = await this.redisClient.get(saltKey) ?? '';
		return createHmac('sha256', salt).update(getIpHash(ip)).digest('hex');
	}

	private async consume(key: string, max: number): Promise<boolean> {
		const redisKey = `noq:guest:${key}`;
		await this.redisClient.set(redisKey, 0, 'EX', WINDOW_SECONDS, 'NX');
		return await this.redisClient.incr(redisKey) <= max;
	}

	private async verifyCaptcha(ps: Record<string, unknown>): Promise<void> {
		const m = this.serverSettings;
		const response = (key: string) => ps[key] as string | null | undefined;

		if (m.enableHcaptcha && m.hcaptchaSecretKey) {
			await this.captchaService.verifyHcaptcha(m.hcaptchaSecretKey, response('hcaptcha-response'));
		}
		if (m.enableMcaptcha && m.mcaptchaSecretKey && m.mcaptchaSitekey && m.mcaptchaInstanceUrl) {
			await this.captchaService.verifyMcaptcha(m.mcaptchaSecretKey, m.mcaptchaSitekey, m.mcaptchaInstanceUrl, response('m-captcha-response'));
		}
		if (m.enableRecaptcha && m.recaptchaSecretKey) {
			await this.captchaService.verifyRecaptcha(m.recaptchaSecretKey, response('g-recaptcha-response'));
		}
		if (m.enableTurnstile && m.turnstileSecretKey) {
			await this.captchaService.verifyTurnstile(m.turnstileSecretKey, response('turnstile-response'));
		}
		if (m.enableTestcaptcha) {
			await this.captchaService.verifyTestcaptcha(response('testcaptcha-response'));
		}
	}
}
