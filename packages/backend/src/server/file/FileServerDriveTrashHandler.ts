/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as fs from 'node:fs';
import type { DriveTrashFilesRepository } from '@/models/_.js';
import type { InternalStorageService } from '@/core/InternalStorageService.js';
import { driveTrashExpiresAt } from '@/core/DriveTrashService.js';
import { contentDisposition } from '@/misc/content-disposition.js';
import { handleRangeRequest, getSafeContentType } from './FileServerUtils.js';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * ゴミ箱の中のファイル。鍵を API で知る本人が見るためのもので、どこにも控えさせない
 */
export class FileServerDriveTrashHandler {
	constructor(
		private driveTrashFilesRepository: DriveTrashFilesRepository,
		private internalStorageService: InternalStorageService,
	) {}

	public async handle(request: FastifyRequest<{ Params: { key: string } }>, reply: FastifyReply) {
		const key = request.params.key;
		reply.header('Cache-Control', 'private, no-store');

		const row = /^[a-zA-Z0-9-]+$/.test(key) ? await this.driveTrashFilesRepository.findOneBy([
			{ accessKey: key },
			{ thumbnailAccessKey: key },
			{ webpublicAccessKey: key },
		]) : null;

		if (row == null || driveTrashExpiresAt(row.deletedAt) <= new Date()) {
			reply.code(404);
			return reply.send();
		}

		const path = this.internalStorageService.resolvePath(key);
		const stat = await fs.promises.stat(path).catch(() => null);
		if (stat == null) {
			reply.code(404);
			return reply.send();
		}

		const mime = key === row.thumbnailAccessKey ? 'image/webp'
			: key === row.webpublicAccessKey ? (row.data.webpublicType ?? row.data.type)
			: row.data.type;
		reply.header('Content-Type', getSafeContentType(mime));
		reply.header('Content-Disposition', contentDisposition('inline', row.data.name));
		return handleRangeRequest(reply, request.headers.range as string | undefined, stat.size, path);
	}
}
