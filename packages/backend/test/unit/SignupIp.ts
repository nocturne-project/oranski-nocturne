/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { SignupApiService } from '@/server/api/SignupApiService.js';
import { CleanProcessorService } from '@/queue/processors/CleanProcessorService.js';
import ShowUser from '@/server/api/endpoints/admin/show-user.js';

// DB を使わず、依存だけを差し替えて登録時 IP の扱いを確かめる
function make<T>(cls: { prototype: T }, fields: Record<string, unknown>): T {
	return Object.assign(Object.create(cls.prototype as object), fields) as T;
}

const reply = { code: vi.fn(), send: vi.fn() } as any;

function signupService(meta: Record<string, unknown>, insert = vi.fn(async () => {})) {
	const userPendingsRepository = {
		findOneByOrFail: vi.fn(async () => ({ id: 'p1', username: 'alice', password: 'x', email: 'a@example.com', signupIp: '192.0.2.1' })),
		insertOne: vi.fn(async (x: any) => x),
		delete: vi.fn(),
	};
	const service = make(SignupApiService, {
		meta: { enableIpLogging: true, emailRequiredForSignup: false, preservedUsernames: [], ...meta },
		config: { url: 'https://example.com' },
		userSignupIpsRepository: { insert },
		userPendingsRepository,
		usersRepository: { exists: vi.fn(async () => false) },
		usedUsernamesRepository: { exists: vi.fn(async () => false) },
		userProfilesRepository: { findOneByOrFail: vi.fn(async () => ({ userId: 'u1' })), update: vi.fn() },
		registrationTicketsRepository: { findOneBy: vi.fn(async () => null) },
		idService: { gen: () => 'p1', parse: () => ({ date: new Date() }) },
		signupService: { signup: vi.fn(async () => ({ account: { id: 'u1', username: 'alice' }, secret: 's' })) },
		signinService: { signin: vi.fn(() => 'signed-in') },
		userEntityService: { pack: vi.fn(async () => ({})) },
		emailService: { sendEmail: vi.fn(), validateEmailForAccount: vi.fn(async () => ({ available: true })) },
		slackNotificationService: { sendSignupSuccessNotification: vi.fn(), sendSignupErrorNotification: vi.fn() },
	});
	return { service, insert, userPendingsRepository };
}

const request = (ip: string, body: Record<string, string>) => ({ ip, body, headers: {} }) as any;

describe('登録時 IP の記録', () => {
	test('/signup の IP を記録する', async () => {
		const { service, insert } = signupService({});
		await service.signup(request('198.51.100.1', { username: 'alice', password: 'pw' }), reply);
		expect(insert).toHaveBeenCalledWith({ userId: 'u1', ip: '198.51.100.1', createdAt: expect.any(Date) });
	});

	test('enableIpLogging が false なら記録しない', async () => {
		const { service, insert, userPendingsRepository } = signupService({ enableIpLogging: false });
		await service.signup(request('198.51.100.1', { username: 'alice', password: 'pw' }), reply);
		await service.signupPending(request('198.51.100.2', { code: 'c' }), reply);
		expect(insert).not.toHaveBeenCalled();

		const email = signupService({ enableIpLogging: false, emailRequiredForSignup: true });
		await email.service.signup(request('198.51.100.1', { username: 'alice', password: 'pw', emailAddress: 'a@example.com' }), reply);
		expect(email.userPendingsRepository.insertOne).toHaveBeenCalledWith(expect.objectContaining({ signupIp: null }));
		expect(userPendingsRepository.insertOne).not.toHaveBeenCalled();
	});

	test('メール認証の経路では /signup の IP が残る', async () => {
		const { service, insert, userPendingsRepository } = signupService({ emailRequiredForSignup: true });
		await service.signup(request('192.0.2.1', { username: 'alice', password: 'pw', emailAddress: 'a@example.com' }), reply);
		expect(userPendingsRepository.insertOne).toHaveBeenCalledWith(expect.objectContaining({ signupIp: '192.0.2.1' }));
		// 認証リンクは別の IP から開く(記録するのは /signup の IP)
		await service.signupPending(request('203.0.113.9', { code: 'c' }), reply);
		expect(insert).toHaveBeenCalledWith({ userId: 'u1', ip: '192.0.2.1', createdAt: expect.any(Date) });
	});

	test('記録に失敗しても登録は成功し、ログに IP を出さない', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { service } = signupService({}, vi.fn(async () => { throw new Error('params: 198.51.100.1'); }));
		await expect(service.signup(request('198.51.100.1', { username: 'alice', password: 'pw' }), reply)).resolves.toMatchObject({ token: 's' });
		expect(JSON.stringify(log.mock.calls)).not.toContain('198.51.100.1');
		log.mockRestore();
	});

	test('90 日を過ぎた登録時 IP を消す', async () => {
		const repo = () => ({ delete: vi.fn(), update: vi.fn(), find: vi.fn(async () => []), createQueryBuilder: () => {
			const q: any = { where: () => q, andWhere: () => q, getMany: async () => [] };
			return q;
		} });
		const userSignupIpsRepository = repo();
		const userPendingsRepository = repo();
		const service = make(CleanProcessorService, {
			logger: { info: vi.fn(), succ: vi.fn() },
			config: { deactivateAntennaThreshold: 0 },
			idService: { gen: () => 'old' },
			userIpsRepository: repo(),
			userSignupIpsRepository,
			userPendingsRepository,
			antennasRepository: repo(),
			roleAssignmentsRepository: repo(),
			reversiService: { cleanOutdatedGames: vi.fn() },
		});
		await service.process();
		const limit = userSignupIpsRepository.delete.mock.calls[0][0].createdAt.value as Date;
		expect(Math.round((Date.now() - limit.getTime()) / 86400000)).toBe(90);
		expect(userPendingsRepository.update).toHaveBeenCalledWith(expect.anything(), { signupIp: null });
	});

	test('admin/show-user の signupIp は管理者にだけ返す(それ以外は DB も引かない)', async () => {
		const findOneBy = vi.fn(async () => ({ ip: '198.51.100.1' }));
		const endpoint = new ShowUser(
			{ findOneBy: async () => ({ id: 'u1', lastActiveDate: null }), findOneByOrFail: async ({ id }: { id: string }) => ({ id }) } as any,
			{ findOneBy: async () => ({ userId: 'u1' }) } as any,
			{ findBy: async () => [] } as any,
			{ findOneBy } as any,
			{
				isModerator: async () => false,
				isAdministrator: async (u: { id: string }) => u.id === 'admin',
				getUserPolicies: async () => ({ canPublicNote: true }),
				getUserAssigns: async () => [],
				getUserRoles: async () => [],
			} as any,
			{ packMany: async () => [] } as any,
			{} as any,
		);
		const show = (meId: string) => endpoint.exec({ userId: 'aaaaaaaaaa' }, { id: meId } as any, null) as Promise<any>;

		expect((await show('moderator')).signupIp).toBeNull();
		expect(findOneBy).not.toHaveBeenCalled();
		expect((await show('admin')).signupIp).toBe('198.51.100.1');
	});
});
