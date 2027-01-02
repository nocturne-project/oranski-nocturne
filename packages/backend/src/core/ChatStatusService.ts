/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import { promisify } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { In, MoreThan } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { Config } from '@/config.js';
import type { ChatProfilesRepository, ChatStatusesRepository } from '@/models/_.js';
import type { MiChatStatus } from '@/models/ChatStatus.js';
import { FileInfoService } from '@/core/FileInfoService.js';
import { IdService } from '@/core/IdService.js';
import { InternalStorageService } from '@/core/InternalStorageService.js';
import { bindThis } from '@/decorators.js';
import { createTempDir } from '@/misc/create-temp.js';
import { secureRndstr } from '@/misc/secure-rndstr.js';
import { captureDateFromExif, captureDateFromVideoTags, checkCaptureDate } from '@/misc/capture-date.js';

const execFileAsync = promisify(execFile);

export const CHAT_STATUS_VIDEO_SECONDS = 2;
export const CHAT_STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** 期限内に残せる件数。超えた分は古いものから消す */
const MAX_ALIVE_PER_USER = 30;
const MAX_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_INPUT_VIDEO_SECONDS = 10 * 60;
const MAX_INPUT_VIDEO_PIXELS = 4096 * 4096;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// ffmpeg に渡す入力の形式。拡張子や中身の指定で別の読み方をさせない
const VIDEO_FORMATS: Record<string, string> = { 'video/mp4': 'mov', 'video/quicktime': 'mov', 'video/webm': 'matroska' };

export const CHAT_STATUS_MEDIA_MIME = { image: 'image/webp', video: 'video/mp4' } as const;

export class ChatStatusError extends Error {
	constructor(public readonly reason: 'unsupported' | 'tooLarge' | 'captureUnknown' | 'captureTooOld') {
		super(reason);
	}
}

export type ChatStatusSource = 'camera' | 'library';

type StoredMedia = Pick<MiChatStatus, 'accessKey' | 'type' | 'size'>;

@Injectable()
export class ChatStatusService {
	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.chatStatusesRepository)
		private chatStatusesRepository: ChatStatusesRepository,

		@Inject(DI.chatProfilesRepository)
		private chatProfilesRepository: ChatProfilesRepository,

		private fileInfoService: FileInfoService,
		private internalStorageService: InternalStorageService,
		private idService: IdService,
	) {
	}

	@bindThis
	public pack(status: MiChatStatus) {
		return {
			id: status.id,
			text: status.text,
			expiresAt: status.expiresAt.toISOString(),
			media: status.accessKey == null ? null : { type: status.type!, url: `${this.config.url}/chat-status-media/${status.accessKey}` },
		};
	}

	/** 期限内の一言(ユーザーごとに古い順) */
	@bindThis
	public async findAlive(userIds: string[]): Promise<Map<string, MiChatStatus[]>> {
		const map = new Map<string, MiChatStatus[]>();
		if (userIds.length === 0) return map;
		const rows = await this.chatStatusesRepository.find({
			where: { userId: In(userIds), expiresAt: MoreThan(new Date()) },
			order: { expiresAt: 'ASC', id: 'ASC' },
		});
		for (const row of rows) map.set(row.userId, [...map.get(row.userId) ?? [], row]);
		return map;
	}

	@bindThis
	public async findAliveByKey(accessKey: string): Promise<MiChatStatus | null> {
		return await this.chatStatusesRepository.findOneBy({ accessKey, expiresAt: MoreThan(new Date()) });
	}

	@bindThis
	public resolvePath(accessKey: string): string {
		return this.internalStorageService.resolvePath(this.storageKey(accessKey));
	}

	/** 一言を 1 件足す(文字だけ、または写真・動画つき) */
	@bindThis
	public async create(userId: string, text: string, file?: { path: string; source: ChatStatusSource; start: number }): Promise<void> {
		const [dir, cleanup] = await createTempDir();
		try {
			const out = `${dir}/out`;
			const media: StoredMedia = file == null ? { accessKey: null, type: null, size: 0 } : await this.prepare(file, out);
			const row = {
				id: this.idService.gen(),
				userId,
				text,
				...media,
				expiresAt: new Date(Date.now() + CHAT_STATUS_LIFETIME_MS),
			};
			// 行を先に作る(ファイルだけが残って消せなくなるのを防ぐ)
			await this.chatStatusesRepository.insert(row);
			if (row.accessKey != null) {
				try {
					this.internalStorageService.saveFromPath(this.storageKey(row.accessKey), out);
				} catch (err) {
					// 途中まで書いたファイルも消す(消せなければ行を残し、掃除でやり直す)
					await this.remove([row]);
					throw err;
				}
			}
		} finally {
			cleanup();
		}

		const alive = (await this.findAlive([userId])).get(userId) ?? [];
		await this.remove(alive.slice(0, Math.max(0, alive.length - MAX_ALIVE_PER_USER)));
		await this.syncProfile(userId);
	}

	/** 受け取ったファイルを検査し、メタデータ(位置情報・撮影日時など)を落として作り直す */
	@bindThis
	private async prepare(file: { path: string; source: ChatStatusSource; start: number }, out: string): Promise<StoredMedia> {
		const { size } = await fs.promises.stat(file.path);
		if (size > MAX_INPUT_BYTES) throw new ChatStatusError('tooLarge');
		const { mime } = await this.fileInfoService.detectType(file.path);

		let type: 'image' | 'video';
		if (IMAGE_TYPES.includes(mime)) {
			type = 'image';
			await this.processImage(file.path, out, file.source);
		} else if (Object.hasOwn(VIDEO_FORMATS, mime)) {
			type = 'video';
			await this.processVideo(file.path, out, VIDEO_FORMATS[mime], file);
		} else {
			throw new ChatStatusError('unsupported');
		}
		return { accessKey: secureRndstr(48), type, size: (await fs.promises.stat(out)).size };
	}

	/** プロフィールに出す一言は、残っているうちの最新にそろえる */
	@bindThis
	private async syncProfile(userId: string): Promise<void> {
		const latest = (await this.findAlive([userId])).get(userId)?.at(-1);
		await this.chatProfilesRepository.createQueryBuilder().insert()
			.values({ userId, statusText: latest?.text ?? '', statusExpiresAt: latest?.expiresAt ?? null })
			.orUpdate(['statusText', 'statusExpiresAt'], ['userId'])
			.execute();
	}

	@bindThis
	private checkSource(source: ChatStatusSource, captured: () => Date | null): void {
		// アプリ内のカメラで撮ったものは、撮影日時を持たないので調べない
		if (source === 'camera') return;
		const result = checkCaptureDate(captured());
		if (result === 'unknown') throw new ChatStatusError('captureUnknown');
		if (result === 'tooOld') throw new ChatStatusError('captureTooOld');
	}

	@bindThis
	private async processImage(path: string, out: string, source: ChatStatusSource): Promise<void> {
		const image = sharp(path, { limitInputPixels: 50_000_000 });
		const metadata = await image.metadata().catch(() => { throw new ChatStatusError('unsupported'); });
		this.checkSource(source, () => captureDateFromExif(metadata.exif));
		// sharp は指定しない限りメタデータを書き出さない
		await image
			.rotate()
			.resize(1440, 1440, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 82 })
			.toFile(out)
			.catch(() => { throw new ChatStatusError('unsupported'); });
	}

	@bindThis
	private async processVideo(path: string, out: string, format: string, options: { source: ChatStatusSource; start: number }): Promise<void> {
		const probe = await execFileAsync('ffprobe', [
			'-v', 'error', '-protocol_whitelist', 'file', '-f', format,
			'-show_format', '-show_streams', '-of', 'json', path,
		], { timeout: 30_000, maxBuffer: 4 * 1024 * 1024 }).catch(() => { throw new ChatStatusError('unsupported'); });
		const info = JSON.parse(probe.stdout) as {
			format?: { duration?: string; tags?: Record<string, unknown> };
			streams?: { codec_type?: string; width?: number; height?: number }[];
		};
		const video = info.streams?.find(s => s.codec_type === 'video');
		if (video == null || (video.width ?? 0) * (video.height ?? 0) > MAX_INPUT_VIDEO_PIXELS) throw new ChatStatusError('unsupported');
		this.checkSource(options.source, () => captureDateFromVideoTags(info.format?.tags));

		// ブラウザで録画した webm は長さを持たないことがある
		const duration = Number(info.format?.duration);
		if (duration > MAX_INPUT_VIDEO_SECONDS) throw new ChatStatusError('tooLarge');
		const start = Number.isFinite(duration) ? Math.max(0, Math.min(options.start, duration - CHAT_STATUS_VIDEO_SECONDS)) : 0;

		await execFileAsync('ffmpeg', [
			'-nostdin', '-v', 'error', '-y',
			'-protocol_whitelist', 'file', '-f', format,
			'-ss', start.toFixed(3), '-i', path,
			'-t', String(CHAT_STATUS_VIDEO_SECONDS),
			// 映像だけを作り直す(音声・字幕・位置情報などは持ち込まない)
			'-map', '0:v:0', '-an', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
			// 短い辺を 720 までにする
			'-vf', "scale='if(gt(iw,ih),-2,trunc(min(720,iw)/2)*2)':'if(gt(iw,ih),trunc(min(720,ih)/2)*2,-2)',fps=30,setsar=1",
			'-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p',
			'-movflags', '+faststart', '-threads', '2', '-f', 'mp4', out,
		], { timeout: 60_000 }).catch(() => { throw new ChatStatusError('unsupported'); });

		// 開始位置が末尾を超えるなどで、中身の無いファイルになっていないか
		if ((await fs.promises.stat(out)).size < 1024) throw new ChatStatusError('unsupported');
	}

	@bindThis
	private storageKey(accessKey: string): string {
		return `chat-status-${accessKey}`;
	}

	@bindThis
	private async remove(rows: MiChatStatus[]): Promise<number> {
		let removed = 0;
		for (const row of rows) {
			// ファイルを消せなかったら行を残し、次の掃除でやり直す
			if (row.accessKey != null) {
				try {
					await fs.promises.rm(this.resolvePath(row.accessKey), { force: true });
				} catch {
					continue;
				}
			}
			await this.chatStatusesRepository.delete({ id: row.id });
			removed++;
		}
		return removed;
	}

	/** 自分の一言を 1 件消す。無ければ false */
	@bindThis
	public async delete(userId: string, id: string): Promise<boolean> {
		const row = await this.chatStatusesRepository.findOneBy({ id, userId });
		if (row == null) return false;
		await this.remove([row]);
		await this.syncProfile(userId);
		return true;
	}

	@bindThis
	public async deleteByUser(userId: string): Promise<void> {
		await this.remove(await this.chatStatusesRepository.findBy({ userId }));
	}

	/** 期限切れと、持ち主がいなくなった(退会した)ものを消す */
	@bindThis
	public async cleanup(): Promise<number> {
		const rows = await this.chatStatusesRepository.createQueryBuilder('s')
			.where('s.expiresAt <= :now', { now: new Date() })
			.orWhere('NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = s."userId" AND u."isDeleted" = FALSE)')
			.getMany();
		return await this.remove(rows);
	}
}
