/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { IsNull, Not } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { Config } from '@/config.js';
import type { TermsConsentsRepository, TermsExemptUsersRepository, TermsVersionsRepository, UsersRepository, MiUser } from '@/models/_.js';
import type { MiTermsVersion } from '@/models/Terms.js';
import { IdService } from '@/core/IdService.js';
import { MetaService } from '@/core/MetaService.js';
import { NotificationService } from '@/core/NotificationService.js';
import { bindThis } from '@/decorators.js';
import { MemoryKVCache, MemorySingleCache } from '@/misc/cache.js';
import { diffTerms } from '@/misc/terms-diff.js';
import { IdentifiableError } from '@/misc/identifiable-error.js';
import { trackPromise } from '@/misc/promise-tracker.js';

export const termsErrorIds = {
	noSuchVersion: 'e7a0c2d4-1b63-4f0e-9a51-6c2d7f8b1a01',
	noDraft: 'e7a0c2d4-1b63-4f0e-9a51-6c2d7f8b1a02',
	notCurrent: 'e7a0c2d4-1b63-4f0e-9a51-6c2d7f8b1a03',
	noSuchUser: 'e7a0c2d4-1b63-4f0e-9a51-6c2d7f8b1a04',
} as const;

function fail(key: keyof typeof termsErrorIds): never {
	throw new IdentifiableError(termsErrorIds[key], key);
}

@Injectable()
export class TermsService {
	// web は複数台なので、公開は他の台にはこの寿命の分だけ遅れて届く
	private requiredCache = new MemorySingleCache<MiTermsVersion | null>(1000 * 10);
	// 「同意が要らない」だけを覚える。要る人は毎回調べるので、どの台で同意してもすぐ解ける
	private passedCache = new MemoryKVCache<true>(1000 * 60);

	constructor(
		@Inject(DI.config)
		private config: Config,
		@Inject(DI.termsVersionsRepository)
		private termsVersionsRepository: TermsVersionsRepository,
		@Inject(DI.termsConsentsRepository)
		private termsConsentsRepository: TermsConsentsRepository,
		@Inject(DI.termsExemptUsersRepository)
		private termsExemptUsersRepository: TermsExemptUsersRepository,
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,
		private idService: IdService,
		private metaService: MetaService,
		private notificationService: NotificationService,
	) {
	}

	/** 公開済みの版(新しい順) */
	@bindThis
	public async published(): Promise<MiTermsVersion[]> {
		return await this.termsVersionsRepository.find({ where: { publishedAt: Not(IsNull()) }, order: { version: 'DESC' } });
	}

	@bindThis
	public async current(): Promise<MiTermsVersion | null> {
		return await this.termsVersionsRepository.findOne({ where: { publishedAt: Not(IsNull()) }, order: { version: 'DESC' } });
	}

	@bindThis
	public async getPublished(version: number): Promise<MiTermsVersion> {
		const found = await this.termsVersionsRepository.findOneBy({ version, publishedAt: Not(IsNull()) });
		return found ?? fail('noSuchVersion');
	}

	/** 同意を求めている最新の版 */
	@bindThis
	private async required(): Promise<MiTermsVersion | null> {
		const cached = this.requiredCache.get();
		if (cached !== undefined) return cached;
		const found = await this.termsVersionsRepository.findOne({ where: { publishedAt: Not(IsNull()), requireConsent: true }, order: { version: 'DESC' } });
		this.requiredCache.set(found);
		return found;
	}

	/** この利用者がまだ同意していない版。同意が要らなければ null */
	@bindThis
	public async pendingFor(user: { id: MiUser['id']; host: MiUser['host'] }, fresh = false): Promise<MiTermsVersion | null> {
		if (user.host != null) return null;
		// 公開の直後でも画面がすぐ出せるように、状態の問い合わせは覚えた版を使わない
		if (fresh) this.requiredCache.delete();
		const required = await this.required();
		if (required == null) return null;
		// 公開後に登録した人は、登録のときに同意している
		if (this.idService.parse(user.id).date >= required.publishedAt!) return null;

		const key = `${user.id}:${required.version}`;
		if (this.passedCache.get(key)) return null;
		const passed = await this.termsConsentsRepository.existsBy({ userId: user.id, version: required.version })
			|| await this.termsExemptUsersRepository.existsBy({ userId: user.id });
		if (!passed) return required;
		this.passedCache.set(key, true);
		return null;
	}

	@bindThis
	public async consentsOf(userId: MiUser['id']): Promise<Map<number, Date>> {
		const rows = await this.termsConsentsRepository.findBy({ userId });
		return new Map(rows.map(x => [x.version, x.agreedAt]));
	}

	@bindThis
	public async consent(user: { id: MiUser['id'] }, version: number): Promise<void> {
		this.requiredCache.delete();
		const required = await this.required();
		if (required == null || required.version !== version) fail('notCurrent');
		await this.termsConsentsRepository.createQueryBuilder()
			.insert()
			.values({ userId: user.id, version, agreedAt: new Date() })
			.orIgnore()
			.execute();
	}

	@bindThis
	public async draft(): Promise<MiTermsVersion | null> {
		return await this.termsVersionsRepository.findOneBy({ publishedAt: IsNull() });
	}

	@bindThis
	public async saveDraft(data: { termsBody: string; guidelineBody: string; summary: string }): Promise<MiTermsVersion> {
		const draft = await this.draft();
		if (draft != null) {
			await this.termsVersionsRepository.update({ id: draft.id, publishedAt: IsNull() }, data);
			return { ...draft, ...data };
		}
		const current = await this.current();
		return await this.termsVersionsRepository.insertOne({
			id: this.idService.gen(),
			version: (current?.version ?? 0) + 1,
			publishedAt: null,
			requireConsent: true,
			...data,
		});
	}

	/** 下書きを公開して全利用者に知らせる */
	@bindThis
	public async publish(): Promise<MiTermsVersion> {
		const draft = await this.draft();
		if (draft == null || draft.termsBody.trim() === '') fail('noDraft');

		const publishedAt = new Date();
		const result = await this.termsVersionsRepository.update({ id: draft.id, publishedAt: IsNull() }, { publishedAt });
		if (result.affected !== 1) fail('noDraft');
		this.requiredCache.delete();

		// 登録画面やメニューの「利用規約」は、この時点から専用ページを指す
		await this.metaService.update({ termsOfServiceUrl: `${this.config.url}/terms` });

		trackPromise(this.notifyAll(draft.version));
		return { ...draft, publishedAt };
	}

	@bindThis
	private async notifyAll(version: number): Promise<void> {
		const exempt = new Set((await this.termsExemptUsersRepository.find()).map(x => x.userId));
		const users = await this.usersRepository.find({
			select: { id: true },
			where: { host: IsNull(), isDeleted: false, isSuspended: false },
		});
		for (const user of users) {
			if (exempt.has(user.id)) continue;
			this.notificationService.createNotification(user.id, 'termsUpdated', { version });
		}
	}

	// 公開した版の本文は変わらないので、差分は覚えておく(ログインしていなくても呼べるため)
	private diffs = new Map<string, ReturnType<typeof diffTerms>>();

	@bindThis
	public diff(from: MiTermsVersion, to: MiTermsVersion): ReturnType<typeof diffTerms> {
		const key = `${from.id}:${to.id}`;
		const cached = this.diffs.get(key);
		if (cached) return cached;
		const result = diffTerms(from, to);
		if (this.diffs.size >= 100) this.diffs.clear();
		this.diffs.set(key, result);
		return result;
	}

	@bindThis
	public async stats(version: MiTermsVersion, previous: MiTermsVersion | undefined) {
		if (previous == null) return { added: 0, changed: 0, removed: 0 };
		const { added, changed, removed } = this.diff(previous, version);
		return { added, changed, removed };
	}

	@bindThis
	public async exemptUsers() {
		return await this.termsExemptUsersRepository.find({ order: { createdAt: 'ASC' } });
	}

	@bindThis
	public async addExempt(userId: MiUser['id']): Promise<void> {
		if (!await this.usersRepository.existsBy({ id: userId, host: IsNull() })) fail('noSuchUser');
		await this.termsExemptUsersRepository.createQueryBuilder()
			.insert()
			.values({ userId, createdAt: new Date() })
			.orIgnore()
			.execute();
	}

	@bindThis
	public async removeExempt(userId: MiUser['id']): Promise<void> {
		await this.termsExemptUsersRepository.delete({ userId });
		for (const [key] of this.passedCache.entries) {
			if (key.startsWith(`${userId}:`)) this.passedCache.delete(key);
		}
	}
}
