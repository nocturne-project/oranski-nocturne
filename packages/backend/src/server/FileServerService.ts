/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as fs from 'node:fs';
import { resolve } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import type { Config } from '@/config.js';
import type { DriveFilesRepository, DriveTrashFilesRepository, UsersRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { StatusError } from '@/misc/status-error.js';
import type Logger from '@/logger.js';
import { DownloadService } from '@/core/DownloadService.js';
import { InternalStorageService } from '@/core/InternalStorageService.js';
import { FileInfoService } from '@/core/FileInfoService.js';
import { ImageProcessingService } from '@/core/ImageProcessingService.js';
import { VideoProcessingService } from '@/core/VideoProcessingService.js';
import { LoggerService } from '@/core/LoggerService.js';
import { bindThis } from '@/decorators.js';
import { ChatStatusService, CHAT_STATUS_MEDIA_MIME } from '@/core/ChatStatusService.js';
import { handleRequestRedirectToOmitSearch } from '@/misc/fastify-hook-handlers.js';
import { handleRangeRequest } from './file/FileServerUtils.js';
import { FileServerDriveHandler } from './file/FileServerDriveHandler.js';
import { FileServerDriveTrashHandler } from './file/FileServerDriveTrashHandler.js';
import { FileServerFileResolver } from './file/FileServerFileResolver.js';
import { FileServerProxyHandler } from './file/FileServerProxyHandler.js';
import type { FastifyInstance, FastifyRequest, FastifyReply, FastifyPluginOptions } from 'fastify';

@Injectable()
export class FileServerService {
	private logger: Logger;
	private driveHandler: FileServerDriveHandler;
	private driveTrashHandler: FileServerDriveTrashHandler;
	private proxyHandler: FileServerProxyHandler;
	private fileResolver: FileServerFileResolver;

	private readonly assets: string;

	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.driveTrashFilesRepository)
		private driveTrashFilesRepository: DriveTrashFilesRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		private chatStatusService: ChatStatusService,
		private fileInfoService: FileInfoService,
		private downloadService: DownloadService,
		private imageProcessingService: ImageProcessingService,
		private videoProcessingService: VideoProcessingService,
		private internalStorageService: InternalStorageService,
		private loggerService: LoggerService,
	) {
		this.logger = this.loggerService.getLogger('server', 'gray');
		this.assets = resolve(this.config.rootDir, 'packages/backend/src/server/file/assets');
		this.fileResolver = new FileServerFileResolver(
			this.driveFilesRepository,
			this.fileInfoService,
			this.downloadService,
			this.internalStorageService,
		);
		this.driveHandler = new FileServerDriveHandler(
			this.config,
			this.fileResolver,
			this.assets,
			this.videoProcessingService,
		);
		this.driveTrashHandler = new FileServerDriveTrashHandler(this.driveTrashFilesRepository, this.internalStorageService);
		this.proxyHandler = new FileServerProxyHandler(
			this.config,
			this.fileResolver,
			this.assets,
			this.imageProcessingService,
		);

		//this.createServer = this.createServer.bind(this);
	}

	@bindThis
	public createServer(fastify: FastifyInstance, options: FastifyPluginOptions, done: (err?: Error) => void) {
		fastify.addHook('onRequest', (request, reply, done) => {
			reply.header('Content-Security-Policy', 'default-src \'none\'; img-src \'self\'; media-src \'self\'; style-src \'unsafe-inline\'');
			if (process.env.NODE_ENV === 'development') {
				reply.header('Access-Control-Allow-Origin', '*');
			}
			done();
		});

		fastify.register((fastify, options, done) => {
			fastify.addHook('onRequest', handleRequestRedirectToOmitSearch);
			fastify.get('/files/app-default.jpg', (request, reply) => {
				const file = fs.createReadStream(`${this.assets}/dummy.png`);
				reply.header('Content-Type', 'image/jpeg');
				reply.header('Cache-Control', 'max-age=31536000, immutable');
				return reply.send(file);
			});

			fastify.get<{ Params: { key: string; } }>('/files/:key', async (request, reply) => {
				return await this.driveHandler.handle(request, reply)
					.catch(err => this.errorHandler(request, reply, err));
			});
			fastify.get<{ Params: { key: string; } }>('/files/:key/*', async (request, reply) => {
				return await reply.redirect(`${this.config.url}/files/${request.params.key}`, 301);
			});
			fastify.get<{ Params: { key: string; } }>('/drive-trash/:key', async (request, reply) => {
				return await this.driveTrashHandler.handle(request, reply)
					.catch(err => this.errorHandler(request, reply, err));
			});
			done();
		});

		// チャットの一言の写真・動画。ドライブを通さず、期限内だけ返す(CDN に残さない)
		fastify.get<{ Params: { key: string; } }>('/chat-status-media/:key', async (request, reply) => {
			return await this.sendChatStatusMedia(request, reply)
				.catch(err => {
					this.logger.error(`${err}`);
					reply.header('Cache-Control', 'no-store');
					return reply.code(500).send();
				});
		});

		fastify.get<{
			Params: { url: string; };
			Querystring: { url?: string; };
		}>('/proxy/:url*', async (request, reply) => {
			return await this.proxyHandler.handle(request, reply)
				.catch(err => this.errorHandler(request, reply, err));
		});

		done();
	}

	@bindThis
	private async sendChatStatusMedia(request: FastifyRequest<{ Params: { key: string } }>, reply: FastifyReply) {
		const media = await this.chatStatusService.findAliveByKey(request.params.key);
		const alive = media?.accessKey != null && await this.usersRepository.existsBy({ id: media.userId, isSuspended: false, isDeleted: false });
		const path = alive ? this.chatStatusService.resolvePath(media.accessKey!) : null;
		const size = path == null ? null : await fs.promises.stat(path).then(s => s.size, () => null);
		if (media == null || path == null || size == null) {
			reply.header('Cache-Control', 'no-store');
			return reply.code(404).send();
		}

		const maxAge = Math.max(0, Math.min(3600, Math.floor((media.expiresAt.getTime() - Date.now()) / 1000)));
		reply.header('Content-Type', CHAT_STATUS_MEDIA_MIME[media.type!]);
		reply.header('Cache-Control', `private, max-age=${maxAge}`);
		reply.header('X-Content-Type-Options', 'nosniff');

		// 範囲の指定がおかしいものは、指定なしとして全体を返す
		const m = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
		const start = m == null ? null : Number(m[1]);
		const end = m == null || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
		const range = start != null && start <= end ? `bytes=${start}-${end}` : undefined;
		return reply.send(handleRangeRequest(reply, range, size, path));
	}

	@bindThis
	private async errorHandler(request: FastifyRequest<{ Params?: { [x: string]: any }; Querystring?: { [x: string]: any }; }>, reply: FastifyReply, err?: any) {
		this.logger.error(`${err}`);

		reply.header('Cache-Control', 'max-age=300');

		if (request.query && 'fallback' in request.query) {
			return reply.sendFile('/dummy.png', this.assets);
		}

		if (err instanceof StatusError && (err.statusCode === 302 || err.isClientError)) {
			reply.code(err.statusCode);
			return;
		}

		reply.code(500);
		return;
	}
}
