/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import ms from 'ms';
import * as Redis from 'ioredis';
import { Inject, Injectable } from '@nestjs/common';
import { IsNull } from 'typeorm';
import type { Config } from '@/config.js';
import { DI } from '@/di-symbols.js';
import type { MiMeta } from '@/models/Meta.js';
import type { ChatRoomsRepository, UsersRepository } from '@/models/_.js';
import { CaptchaService } from '@/core/CaptchaService.js';
import { ChatService } from '@/core/ChatService.js';
import { EmailService } from '@/core/EmailService.js';
import { LoggerService } from '@/core/LoggerService.js';
import { UtilityService } from '@/core/UtilityService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { escapeHtml } from '@/misc/escape-html.js';
import {
	CONTACT_BODY_MAX_LENGTH,
	contactFormForwarding,
	formatContactText,
	isBlankContactBody,
	parseChatRoomUrl,
	toPlainMfm,
} from '@/misc/contact-form.js';
import type { ContactContent } from '@/misc/contact-form.js';

// 全員の合計の上限(IP を変えながらの大量送信に備える)
const GLOBAL_LIMIT_PER_HOUR = 30;

export const meta = {
	tags: ['meta'],

	requireCredential: false,

	description: 'Send a message to the server operators from the contact form.',

	limit: {
		duration: ms('1hour'),
		max: 5,
		minInterval: ms('10sec'),
	},

	errors: {
		emptyBody: {
			message: 'The message is empty.',
			code: 'EMPTY_BODY',
			id: '1c0b1a53-6f3e-4a83-9a5e-9a0f4a3f0d11',
		},
		invalidEmail: {
			message: 'The email address is invalid.',
			code: 'INVALID_EMAIL',
			id: '6f6a2d0b-3c55-4f7e-8a5b-6c1a0f1f9b22',
		},
		captchaFailed: {
			message: 'Captcha verification failed.',
			code: 'CAPTCHA_FAILED',
			id: '9b7f6a31-58a4-4a6e-8a39-0a7b7a1b7c33',
		},
		tooManyMessages: {
			message: 'Too many messages. Please try again later.',
			code: 'TOO_MANY_MESSAGES',
			id: 'b2d4a1c8-9f4e-4d0c-8b62-2a4f5e6d8f44',
		},
		unavailable: {
			message: 'The contact form is not available.',
			code: 'UNAVAILABLE',
			id: '0e8c9d27-7a15-4b7e-a0d3-5f2c3b4a1e55',
		},
		deliveryFailed: {
			message: 'Failed to deliver the message.',
			code: 'DELIVERY_FAILED',
			id: '4a9e2f60-1b83-4c2d-9e74-8d6b5c3a2f66',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		body: { type: 'string', maxLength: CONTACT_BODY_MAX_LENGTH },
		email: { type: 'string', maxLength: 254, nullable: true },
		'hcaptcha-response': { type: 'string', nullable: true },
		'g-recaptcha-response': { type: 'string', nullable: true },
		'turnstile-response': { type: 'string', nullable: true },
		'm-captcha-response': { type: 'string', nullable: true },
		'testcaptcha-response': { type: 'string', nullable: true },
	},
	required: ['body'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.meta)
		private serverSettings: MiMeta,

		@Inject(DI.redis)
		private redisClient: Redis.Redis,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.chatRoomsRepository)
		private chatRoomsRepository: ChatRoomsRepository,

		private captchaService: CaptchaService,
		private chatService: ChatService,
		private emailService: EmailService,
		private utilityService: UtilityService,
		private loggerService: LoggerService,
	) {
		super(meta, paramDef, async (ps, me) => {
			// 注意: ApiError でない例外は ApiCallService が引数ごとログに出す。
			// 問い合わせの内容をログに残さないよう、ここから外へ生の例外を投げない。
			const logger = this.loggerService.getLogger('contact');

			const body = ps.body.trim();
			if (isBlankContactBody(body)) throw new ApiError(meta.errors.emptyBody);

			const email = ps.email?.trim() ? ps.email.trim() : null;
			if (email != null && !this.utilityService.validateEmailFormat(email)) throw new ApiError(meta.errors.invalidEmail);

			const toEmail = this.serverSettings.enableEmail ? this.serverSettings.contactFormEmail : null;
			const forwarding = contactFormForwarding(this.serverSettings);
			const roomId = forwarding.roomUrl ? parseChatRoomUrl(forwarding.roomUrl, this.config.url) : null;
			if (!toEmail && !roomId) throw new ApiError(meta.errors.unavailable);

			try {
				await this.verifyCaptcha(ps);
			} catch {
				throw new ApiError(meta.errors.captchaFailed);
			}

			let delivered = false;

			try {
				const key = 'contactForm:global';
				const count = await this.redisClient.incr(key);
				if (count === 1) await this.redisClient.expire(key, 60 * 60);
				if (count > GLOBAL_LIMIT_PER_HOUR) throw new ApiError(meta.errors.tooManyMessages);

				const content: ContactContent = {
					body,
					email,
					user: me ? { id: me.id, username: me.username } : null,
				};

				if (roomId) {
					try {
						await this.postToRoom(roomId, content);
						delivered = true;
					} catch (err) {
						logger.warn(`failed to post to the chat room: ${(err as Error).name}`);
					}
				}

				if (toEmail) {
					try {
						const text = formatContactText(content);
						await this.emailService.sendEmail(toEmail, 'お問い合わせフォーム', escapeHtml(text).replace(/\n/g, '<br>'), text);
						delivered = true;
					} catch (err) {
						logger.warn(`failed to send the email: ${(err as Error).name}`);
					}
				}
			} catch (err) {
				if (err instanceof ApiError) throw err;
				logger.warn(`failed to deliver: ${(err as Error).name}`);
			}

			if (!delivered) throw new ApiError(meta.errors.deliveryFailed);
		});
	}

	private async postToRoom(roomId: string, content: ContactContent): Promise<void> {
		const username = contactFormForwarding(this.serverSettings).senderUsername;
		if (!username) throw new Error('sender is not configured');

		const sender = await this.usersRepository.findOneByOrFail({ usernameLower: username.toLowerCase(), host: IsNull() });
		if (sender.isSuspended || sender.isDeleted) throw new Error('sender is unavailable');
		const room = await this.chatRoomsRepository.findOneByOrFail({ id: roomId });

		// 参加していないアカウントは createMessageToRoom が例外を投げる
		await this.chatService.createMessageToRoom(sender, room, { text: toPlainMfm(formatContactText(content)) });
	}

	private async verifyCaptcha(ps: Record<string, string | null | undefined>): Promise<void> {
		// SignupApiService と同じく、テストでは検証しない
		if (process.env.NODE_ENV === 'test') return;

		const s = this.serverSettings;
		if (s.enableHcaptcha && s.hcaptchaSecretKey) {
			await this.captchaService.verifyHcaptcha(s.hcaptchaSecretKey, ps['hcaptcha-response']);
		}
		if (s.enableMcaptcha && s.mcaptchaSecretKey && s.mcaptchaSitekey && s.mcaptchaInstanceUrl) {
			await this.captchaService.verifyMcaptcha(s.mcaptchaSecretKey, s.mcaptchaSitekey, s.mcaptchaInstanceUrl, ps['m-captcha-response']);
		}
		if (s.enableRecaptcha && s.recaptchaSecretKey) {
			await this.captchaService.verifyRecaptcha(s.recaptchaSecretKey, ps['g-recaptcha-response']);
		}
		if (s.enableTurnstile && s.turnstileSecretKey) {
			await this.captchaService.verifyTurnstile(s.turnstileSecretKey, ps['turnstile-response']);
		}
		if (s.enableTestcaptcha) {
			await this.captchaService.verifyTestcaptcha(ps['testcaptcha-response']);
		}
	}
}
