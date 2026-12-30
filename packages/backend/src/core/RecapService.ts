/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 2026年のふりかえり(spec 031)。集計は Redis に一時保存し、共有の設定だけを registry_item に残す(DB の変更なし)。

import { Inject, Injectable } from '@nestjs/common';
import { In, IsNull } from 'typeorm';
import * as Redis from 'ioredis';
import { DI } from '@/di-symbols.js';
import type {
	ChatMessagesRepository,
	DriveFilesRepository,
	FollowingsRepository,
	NotesRepository,
	RegistryItemsRepository,
	UserProfilesRepository,
	UsersRepository,
	BlockingsRepository,
	MutingsRepository,
	MiMeta,
	MiNote,
	MiUser,
} from '@/models/_.js';
import type { Packed } from '@/misc/json-schema.js';
import { IdService } from '@/core/IdService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { bindThis } from '@/decorators.js';
import { secureRndstr } from '@/misc/secure-rndstr.js';

export const RECAP_YEAR = 2026;
const START = Date.parse('2026-01-01T00:00:00+09:00');
const END = Date.parse('2027-01-01T00:00:00+09:00');
const JST = 9 * 60 * 60 * 1000;
const BUZZ_REACTIONS = 10;
const CACHE_SEC = 6 * 60 * 60;
const NOTE_PAGE = 10000;
const DOMAIN = 'sys:recap';
const SCOPE = ['recap'];

export type RecapShowOptions = { numbers: boolean; notes: boolean; names: boolean };

type Counted = { userId: string; count: number };
type ReactionCount = { reaction: string; count: number };

export type RecapStats = {
	notes: { total: number; renotes: number; days: number; months: number[]; weekdays: number[]; hours: number[]; chatSent: number; reactionsReceived: number };
	active: { days: number; months: number[]; longestStreak: number };
	firstNoteId: string | null;
	popular: { noteId: string; reactions: number } | null;
	illust: { count: number; top: { fileId: string; noteId: string }[] };
	seen: Counted[] | null;
	talked: Counted[] | null;
	given: ReactionCount[] | null;
	received: ReactionCount[];
	givers: Counted[] | null;
	buzz: { count: number; firstNoteId: string | null };
	follow: { followers: number; following: number; followersByMonth: number[]; followingByMonth: number[] };
	tags: { tag: string; count: number }[];
	computedAt: string;
};

export type RecapShare = { slug: string; userId: MiUser['id']; show: RecapShowOptions };
export type RecapBattle = { slug: string; userId: MiUser['id']; targetSlug: string };

function zeros(n: number): number[] {
	return new Array<number>(n).fill(0);
}

function jstParts(ms: number): { month: number; weekday: number; hour: number; day: string } {
	const d = new Date(ms + JST);
	return { month: d.getUTCMonth(), weekday: d.getUTCDay(), hour: d.getUTCHours(), day: `${d.getUTCMonth() + 1}/${d.getUTCDate()}` };
}

function topOf<T extends { count: number }>(list: T[], n: number): T[] {
	return list.sort((a, b) => b.count - a.count).slice(0, n);
}

function longestRun(days: Set<number>): number {
	let best = 0;
	for (const d of days) {
		if (days.has(d - 1)) continue;
		let len = 1;
		while (days.has(d + len)) len++;
		best = Math.max(best, len);
	}
	return best;
}

// 本人の「過去のノートはフォロワーのみ / 非公開」の設定で隠れる境目(これより後の投稿だけが他の人に公開)
function hiddenUntil(user: MiUser): number {
	return Math.max(...[user.makeNotesFollowersOnlyBefore, user.makeNotesHiddenBefore]
		.map(x => x == null ? 0 : x <= 0 ? Date.now() + x * 1000 : x * 1000));
}

@Injectable()
export class RecapService {
	private inflight = new Map<string, Promise<RecapStats>>();

	constructor(
		@Inject(DI.meta)
		private serverSettings: MiMeta,

		@Inject(DI.redis)
		private redisClient: Redis.Redis,

		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		@Inject(DI.chatMessagesRepository)
		private chatMessagesRepository: ChatMessagesRepository,

		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		@Inject(DI.userProfilesRepository)
		private userProfilesRepository: UserProfilesRepository,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,

		@Inject(DI.mutingsRepository)
		private mutingsRepository: MutingsRepository,

		@Inject(DI.registryItemsRepository)
		private registryItemsRepository: RegistryItemsRepository,

		private idService: IdService,
		private noteEntityService: NoteEntityService,
		private userEntityService: UserEntityService,
		private driveFileEntityService: DriveFileEntityService,
		private customEmojiService: CustomEmojiService,
	) {
	}

	//#region 集計

	@bindThis
	public async getStats(user: MiUser): Promise<RecapStats> {
		const userId = user.id;
		// 公開範囲の設定を変えたら作り直す
		const key = `recap:v1:${RECAP_YEAR}:${userId}:${user.makeNotesFollowersOnlyBefore}:${user.makeNotesHiddenBefore}`;
		const cached = await this.redisClient.get(key);
		if (cached != null) return JSON.parse(cached) as RecapStats;

		let running = this.inflight.get(key);
		if (running == null) {
			running = this.compute(user).then(async stats => {
				await this.redisClient.set(key, JSON.stringify(stats), 'EX', CACHE_SEC);
				return stats;
			}).finally(() => this.inflight.delete(key));
			this.inflight.set(key, running);
		}
		return running;
	}

	// 年の範囲を月ごとの id の範囲に分ける(1 回のクエリを statement_timeout に収める)
	private monthRanges(): { from: string; to: string }[] {
		const ranges: { from: string; to: string }[] = [];
		const now = Date.now();
		for (let m = 0; m < 12; m++) {
			const from = Date.UTC(RECAP_YEAR, m, 1) - JST;
			if (from > now) break;
			const to = Date.UTC(RECAP_YEAR, m + 1, 1) - JST;
			ranges.push({ from: this.idAt(from), to: this.idAt(to) });
		}
		return ranges;
	}

	// IdService.gen は未来の時刻を今に丸めるので、まだ来ていない境目は「今の後ろすべて」にする
	private idAt(ms: number): string {
		return ms > Date.now() ? 'z'.repeat(32) : this.idService.gen(ms);
	}

	// 重い集計は、失敗(時間切れ)しても全体を止めず、その項目だけ出さない
	private async optional<T>(fn: () => Promise<T>): Promise<T | null> {
		try {
			return await fn();
		} catch {
			return null;
		}
	}

	private async compute(user: MiUser): Promise<RecapStats> {
		const userId = user.id;
		const hidden = hiddenUntil(user);
		const from = this.idAt(START);
		const to = this.idAt(END);

		const months = zeros(12);
		const weekdays = zeros(7);
		const hours = zeros(24);
		const days = new Set<string>();
		let total = 0;
		let renotes = 0;
		let reactionsReceived = 0;
		let firstNoteId: string | null = null;
		let popular: { noteId: string; reactions: number } | null = null;
		let buzzCount = 0;
		let buzzFirst: string | null = null;
		const received = new Map<string, number>();
		const tags = new Map<string, number>();
		const imageNotes: { noteId: string; fileIds: string[]; reactions: number }[] = [];
		const talk = new Map<string, number>();

		let cursor = from;
		let inclusive = true;
		for (;;) {
			const rows = await this.notesRepository.createQueryBuilder('note')
				.select(['note.id', 'note.visibility', 'note.text', 'note.cw', 'note.renoteId', 'note.replyUserId', 'note.fileIds', 'note.hasPoll', 'note.reactions', 'note.channelId', 'note.tags'])
				.where('note.userId = :userId', { userId })
				.andWhere(inclusive ? 'note.id >= :cursor' : 'note.id > :cursor', { cursor })
				.andWhere('note.id < :to', { to })
				.andWhere('note.visibility != \'specified\'')
				.orderBy('note.id', 'ASC')
				.limit(NOTE_PAGE)
				.getMany();

			for (const note of rows) {
				const createdAt = this.idService.parse(note.id).date.getTime();
				const at = jstParts(createdAt);
				days.add(at.day);
				if (note.renoteId != null && note.text == null && note.cw == null && note.fileIds.length === 0 && !note.hasPoll) {
					renotes++;
					continue;
				}
				total++;
				months[at.month]++;
				weekdays[at.weekday]++;
				hours[at.hour]++;

				let reactions = 0;
				for (const [reaction, count] of Object.entries(note.reactions)) {
					if (count <= 0) continue;
					reactions += count;
					received.set(reaction, (received.get(reaction) ?? 0) + count);
				}
				reactionsReceived += reactions;

				// 中身(本文・画像・タグ)を出すのは、公開・ホーム(チャンネル外)で、本人の設定でも隠れていない投稿だけ。本人の画面も同じ
				if ((note.visibility !== 'public' && note.visibility !== 'home') || note.channelId != null || createdAt <= hidden) continue;

				firstNoteId ??= note.id;
				if (popular == null || reactions > popular.reactions) popular = { noteId: note.id, reactions };
				if (reactions >= BUZZ_REACTIONS) {
					buzzCount++;
					buzzFirst ??= note.id;
				}
				for (const tag of note.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
				if (note.fileIds.length > 0 && note.cw == null) imageNotes.push({ noteId: note.id, fileIds: note.fileIds, reactions });
				if (note.replyUserId != null && note.replyUserId !== userId) talk.set(note.replyUserId, (talk.get(note.replyUserId) ?? 0) + 1);
			}

			if (rows.length < NOTE_PAGE) break;
			cursor = rows[rows.length - 1].id;
			inclusive = false;
		}

		const excluded = new Set<string>([userId, ...await this.hiddenUserIds(userId)]);

		const [illust, seen, talked, given, givers, chatSent, follow, active] = await Promise.all([
			this.computeIllust(imageNotes),
			this.optional(() => this.computeSeen(userId, excluded)),
			this.optional(() => this.computeTalked(userId, talk, excluded)),
			this.optional(() => this.computeGiven(userId)),
			this.optional(() => this.computeGivers(userId, excluded)),
			this.chatMessagesRepository.createQueryBuilder('message')
				.where('message.fromUserId = :userId', { userId })
				.andWhere('message.id >= :from AND message.id < :to', { from, to })
				.getCount(),
			this.computeFollow(userId, from, to),
			this.computeActive(userId),
		]);

		return {
			notes: { total, renotes, days: days.size, months, weekdays, hours, chatSent, reactionsReceived },
			active,
			firstNoteId,
			popular: popular != null && popular.reactions > 0 ? popular : null,
			illust,
			seen,
			talked,
			given,
			received: topOf([...received].map(([reaction, count]) => ({ reaction, count })), 4),
			givers,
			buzz: { count: buzzCount, firstNoteId: buzzFirst },
			follow,
			tags: topOf([...tags].map(([tag, count]) => ({ tag, count })), 8),
			computedAt: new Date().toISOString(),
		};
	}

	private async computeIllust(imageNotes: { noteId: string; fileIds: string[]; reactions: number }[]): Promise<RecapStats['illust']> {
		const ids = imageNotes.flatMap(n => n.fileIds);
		const images = new Set<string>();
		for (let i = 0; i < ids.length; i += 1000) {
			const files = await this.driveFilesRepository.find({
				where: { id: In(ids.slice(i, i + 1000)), isSensitive: false, excludedFromIllustrationHighlight: false },
				select: { id: true, type: true },
			});
			for (const file of files) if (file.type.startsWith('image/')) images.add(file.id);
		}
		const seen = new Set<string>();
		const list: { fileId: string; noteId: string; reactions: number }[] = [];
		for (const note of imageNotes) {
			for (const fileId of note.fileIds) {
				if (!images.has(fileId) || seen.has(fileId)) continue;
				seen.add(fileId);
				list.push({ fileId, noteId: note.noteId, reactions: note.reactions });
			}
		}
		return {
			count: list.length,
			// 閲覧できない投稿を後で落とすので、多めに持つ
			top: list.sort((a, b) => b.reactions - a.reactions).slice(0, 18).map(x => ({ fileId: x.fileId, noteId: x.noteId })),
		};
	}

	// フォロー中の人が今年書いた公開・ホームの投稿の数(=ホームに流れてきた数の目安)
	private async computeSeen(userId: MiUser['id'], excluded: Set<string>): Promise<Counted[]> {
		const followings = await this.followingsRepository.find({ where: { followerId: userId }, select: { followeeId: true } });
		const ids = followings.map(f => f.followeeId).filter(id => !excluded.has(id));
		const from = this.idAt(START);
		const to = this.idAt(END);
		const deadline = Date.now() + 25_000;
		let result: Counted[] = [];
		for (let i = 0; i < ids.length; i += 25) {
			if (Date.now() > deadline) throw new Error('timeout');
			const rows = await this.notesRepository.createQueryBuilder('note')
				.select('note.userId', 'userId')
				.addSelect('COUNT(*)', 'count')
				.where('note.userId IN (:...ids)', { ids: ids.slice(i, i + 25) })
				.andWhere('note.id >= :from AND note.id < :to', { from, to })
				.andWhere('note.visibility IN (\'public\', \'home\')')
				.groupBy('note.userId')
				.getRawMany<{ userId: string; count: string }>();
			result = topOf(result.concat(rows.map(r => ({ userId: r.userId, count: Number(r.count) }))), 3);
		}
		return result;
	}

	// 返信のやりとり(公開・ホームだけ。DM・フォロワー限定は数えない)
	private async computeTalked(userId: MiUser['id'], sent: Map<string, number>, excluded: Set<string>): Promise<Counted[]> {
		const talk = new Map(sent);
		for (const range of this.monthRanges()) {
			const rows = await this.notesRepository.createQueryBuilder('mine')
				.innerJoin('note', 'reply', 'reply."replyId" = mine.id')
				.select('reply."userId"', 'userId')
				.addSelect('COUNT(*)', 'count')
				.where('mine.userId = :userId', { userId })
				.andWhere('mine.id >= :from AND mine.id < :to', range)
				.andWhere('mine.visibility IN (\'public\', \'home\')')
				.andWhere('reply.visibility IN (\'public\', \'home\')')
				.groupBy('reply."userId"')
				.getRawMany<{ userId: string; count: string }>();
			for (const r of rows) talk.set(r.userId, (talk.get(r.userId) ?? 0) + Number(r.count));
		}
		return topOf([...talk].filter(([id]) => !excluded.has(id)).map(([id, count]) => ({ userId: id, count })), 3);
	}

	private async computeGiven(userId: MiUser['id']): Promise<ReactionCount[]> {
		const counts = new Map<string, number>();
		for (const range of this.monthRanges()) {
			const rows = await this.notesRepository.manager.query<{ reaction: string; count: string }[]>(
				'SELECT "reaction", COUNT(*) AS "count" FROM "note_reaction" WHERE "userId" = $1 AND "id" >= $2 AND "id" < $3 GROUP BY "reaction"',
				[userId, range.from, range.to],
			);
			for (const r of rows) counts.set(r.reaction, (counts.get(r.reaction) ?? 0) + Number(r.count));
		}
		return topOf([...counts].map(([reaction, count]) => ({ reaction, count })), 4);
	}

	private async computeGivers(userId: MiUser['id'], excluded: Set<string>): Promise<Counted[]> {
		const counts = new Map<string, number>();
		for (const range of this.monthRanges()) {
			const rows = await this.notesRepository.manager.query<{ userId: string; count: string }[]>(
				'SELECT r."userId" AS "userId", COUNT(*) AS "count" FROM "note" n INNER JOIN "note_reaction" r ON r."noteId" = n."id" ' +
				'WHERE n."userId" = $1 AND n."id" >= $2 AND n."id" < $3 AND n."visibility" IN (\'public\', \'home\') GROUP BY r."userId"',
				[userId, range.from, range.to],
			);
			for (const r of rows) counts.set(r.userId, (counts.get(r.userId) ?? 0) + Number(r.count));
		}
		return topOf([...counts].filter(([id]) => !excluded.has(id)).map(([id, count]) => ({ userId: id, count })), 3);
	}

	private async computeFollow(userId: MiUser['id'], from: string, to: string): Promise<RecapStats['follow']> {
		const [followers, followings] = await Promise.all([
			this.followingsRepository.createQueryBuilder('f').select('f.id')
				.where('f.followeeId = :userId', { userId }).andWhere('f.id >= :from AND f.id < :to', { from, to }).getMany(),
			this.followingsRepository.createQueryBuilder('f').select('f.id')
				.where('f.followerId = :userId', { userId }).andWhere('f.id >= :from AND f.id < :to', { from, to }).getMany(),
		]);
		const byMonth = (list: { id: string }[]) => {
			const months = zeros(12);
			for (const f of list) months[jstParts(this.idService.parse(f.id).date.getTime()).month]++;
			return months;
		};
		return { followers: followers.length, following: followings.length, followersByMonth: byMonth(followers), followingByMonth: byMonth(followings) };
	}

	// 浮上した日は、画面を開いた記録(loggedInDates。サーバー時刻=UTC の日付)から数える
	private async computeActive(userId: MiUser['id']): Promise<RecapStats['active']> {
		const profile = await this.userProfilesRepository.findOne({ where: { userId }, select: { userId: true, loggedInDates: true } });
		const months = zeros(12);
		const set = new Set<number>();
		for (const date of profile?.loggedInDates ?? []) {
			const [y, m, d] = date.split('/').map(Number);
			if (y !== RECAP_YEAR) continue;
			const day = Date.UTC(y, m - 1, d) / 86400000;
			if (set.has(day)) continue;
			set.add(day);
			months[m - 1]++;
		}
		return { days: set.size, months, longestStreak: longestRun(set) };
	}

	// 名前を出さない相手: 自分がミュート・ブロックした人と、自分をブロックした人
	private async hiddenUserIds(userId: MiUser['id']): Promise<string[]> {
		const [mutes, blocking, blocked] = await Promise.all([
			this.mutingsRepository.find({ where: { muterId: userId }, select: { muteeId: true } }),
			this.blockingsRepository.find({ where: { blockerId: userId }, select: { blockeeId: true } }),
			this.blockingsRepository.find({ where: { blockeeId: userId }, select: { blockerId: true } }),
		]);
		return [...mutes.map(x => x.muteeId), ...blocking.map(x => x.blockeeId), ...blocked.map(x => x.blockerId)];
	}

	//#endregion

	//#region 表示用の組み立て

	// 見る人(me)に合わせて、投稿・画像・利用者を組み立てる。見えないものは出さない
	@bindThis
	public async present(owner: MiUser, stats: RecapStats, show: RecapShowOptions, me: MiUser | null) {
		const isOwner = me != null && me.id === owner.id;
		const contentAllowed = isOwner || show.notes;
		const visitorBlocked = me == null && this.serverSettings.ugcVisibilityForVisitor === 'none';

		// 保存済みの集計は id だけを持つ。公開範囲・削除・本人の設定は、出すたびに確かめ直す
		const hidden = hiddenUntil(owner);
		const noteIds = contentAllowed && !visitorBlocked
			? [...new Set([stats.firstNoteId, stats.popular?.noteId, stats.buzz.firstNoteId, ...stats.illust.top.map(x => x.noteId)].filter(x => x != null))]
			: [];
		const notes = new Map<string, Packed<'Note'>>();
		if (noteIds.length > 0) {
			const found = await this.notesRepository.find({
				where: { id: In(noteIds), userId: owner.id, visibility: In(['public', 'home']), channelId: IsNull() },
				relations: { user: true },
			});
			const shown = found.filter(x => this.idService.parse(x.id).date.getTime() > hidden);
			const packed = await this.noteEntityService.packMany(shown as MiNote[], me, { detail: false });
			for (const note of packed) if (!note.isHidden) notes.set(note.id, note);
		}

		const visibleFiles = stats.illust.top.filter(x => {
			const note = notes.get(x.noteId);
			return note != null && note.cw == null && (note.fileIds?.includes(x.fileId) ?? false);
		}).slice(0, 9);
		const files = visibleFiles.length > 0
			? await this.driveFilesRepository.findBy({ id: In(visibleFiles.map(x => x.fileId)), userId: owner.id, isSensitive: false })
			: [];
		const images = await Promise.all(files.map(async file => ({
			url: this.driveFileEntityService.getThumbnailUrl(file) ?? this.driveFileEntityService.getPublicUrl(file),
			noteId: visibleFiles.find(x => x.fileId === file.id)!.noteId,
		})));

		const tags = (isOwner || show.numbers) && !visitorBlocked ? await this.visibleTags(owner, stats.tags.map(x => x.tag), hidden) : [];

		const withNames = isOwner || show.names;
		// 集計の後のミュート・ブロックも、出すたびに反映する
		const blockedNames = new Set(withNames ? await this.hiddenUserIds(owner.id) : []);
		const peopleIds = withNames && (isOwner || show.numbers)
			? [...new Set([...(stats.seen ?? []), ...(stats.talked ?? []), ...(stats.givers ?? [])].map(x => x.userId).filter(id => !blockedNames.has(id)))]
			: [];
		const users = peopleIds.length > 0
			? await this.usersRepository.findBy({ id: In(peopleIds), isSuspended: false, isDeleted: false })
			: [];
		const packedUsers = new Map((await this.userEntityService.packMany(users, me)).map(u => [u.id, u]));
		const people = (list: Counted[] | null) => !withNames || list == null ? null : list
			.map(x => ({ user: packedUsers.get(x.userId), count: x.count }))
			.filter(x => x.user != null)
			.map(x => ({ user: x.user!, count: x.count }));

		const numbers = isOwner || show.numbers;
		const reactions = async (list: ReactionCount[] | null) => list == null ? null : Promise.all(list.map(async x => ({
			reaction: x.reaction,
			count: x.count,
			url: x.reaction.startsWith(':') ? await this.customEmojiService.populateEmoji(x.reaction.replaceAll(':', ''), null) : null,
		})));

		return {
			year: RECAP_YEAR,
			user: await this.userEntityService.pack(owner, me),
			notes: numbers ? stats.notes : null,
			active: numbers ? stats.active : null,
			content: contentAllowed && !visitorBlocked,
			firstNote: stats.firstNoteId ? notes.get(stats.firstNoteId) ?? null : null,
			popular: stats.popular ? { note: notes.get(stats.popular.noteId) ?? null, reactions: numbers || contentAllowed ? stats.popular.reactions : 0 } : null,
			illust: contentAllowed ? { count: stats.illust.count, images } : null,
			seen: numbers ? people(stats.seen) : null,
			talked: numbers ? people(stats.talked) : null,
			givers: numbers ? people(stats.givers) : null,
			given: numbers ? await reactions(stats.given) : null,
			received: numbers ? await reactions(stats.received) : null,
			buzz: numbers ? { count: stats.buzz.count, firstNote: stats.buzz.firstNoteId ? notes.get(stats.buzz.firstNoteId) ?? null : null } : null,
			follow: numbers ? stats.follow : null,
			tags: numbers ? tags : null,
		};
	}

	// ハッシュタグは本文の一部なので、今も公開の投稿に残っているものだけを出す
	private async visibleTags(owner: MiUser, tags: string[], hidden: number): Promise<RecapStats['tags']> {
		const from = Math.max(START, hidden + 1);
		if (tags.length === 0 || from > Date.now()) return [];
		const rows = await this.notesRepository.manager.query<{ tag: string; count: string }[]>(
			'SELECT t."tag" AS "tag", COUNT(*) AS "count" FROM "note" n CROSS JOIN LATERAL unnest(n."tags") AS t("tag") ' +
			'WHERE n."userId" = $1 AND n."id" >= $2 AND n."id" < $3 AND n."visibility" IN (\'public\', \'home\') AND n."channelId" IS NULL AND t."tag" = ANY($4) GROUP BY t."tag"',
			[owner.id, this.idAt(from), this.idAt(END), tags],
		);
		const counts = new Map(rows.map(r => [r.tag, Number(r.count)]));
		return tags.filter(tag => counts.has(tag)).map(tag => ({ tag, count: counts.get(tag)! }));
	}

	//#endregion

	//#region 共有・対決(registry_item に保存)

	// 凍結・削除された人の共有は出さない
	@bindThis
	public async findOwner(userId: MiUser['id']): Promise<MiUser | null> {
		const user = await this.usersRepository.findOneBy({ id: userId });
		if (user == null || user.host != null || user.isSuspended || user.isDeleted) return null;
		return user;
	}

	@bindThis
	public async getMyShare(userId: MiUser['id']): Promise<RecapShare | null> {
		const items = await this.registryItemsRepository.find({ where: { userId, domain: DOMAIN }, order: { id: 'ASC' } });
		const item = items.find(x => x.value?.type === 'share');
		return item ? this.toShare(item.key, item.userId, item.value) : null;
	}

	private toShare(slug: string, userId: string, value: Record<string, any>): RecapShare {
		return { slug, userId, show: { numbers: value.show?.numbers === true, notes: value.show?.notes === true, names: value.show?.names === true } };
	}

	private async findItem(slug: string, type: 'share' | 'battle') {
		// 同じ鍵を後から作っても、最初に作られた方を使う(乗っ取りを防ぐ)
		const items = await this.registryItemsRepository.find({ where: { domain: DOMAIN, key: slug }, order: { id: 'ASC' }, take: 5 });
		const first = items[0];
		return first != null && first.value?.type === type ? first : null;
	}

	@bindThis
	public async findShare(slug: string): Promise<RecapShare | null> {
		const item = await this.findItem(slug, 'share');
		return item ? this.toShare(item.key, item.userId, item.value) : null;
	}

	@bindThis
	public async findBattle(slug: string): Promise<RecapBattle | null> {
		const item = await this.findItem(slug, 'battle');
		return item && typeof item.value.target === 'string' ? { slug: item.key, userId: item.userId, targetSlug: item.value.target } : null;
	}

	private async insertItem(userId: MiUser['id'], value: Record<string, unknown>): Promise<string> {
		const slug = secureRndstr(8);
		await this.registryItemsRepository.insert({
			id: this.idService.gen(),
			updatedAt: new Date(),
			userId,
			domain: DOMAIN,
			scope: SCOPE,
			key: slug,
			value: value as any,
		});
		return slug;
	}

	@bindThis
	public async saveShare(userId: MiUser['id'], show: RecapShowOptions): Promise<RecapShare> {
		const current = await this.getMyShare(userId);
		if (current != null) {
			await this.registryItemsRepository.update({ userId, domain: DOMAIN, key: current.slug }, { updatedAt: new Date(), value: { type: 'share', show } as any });
			return { slug: current.slug, userId, show };
		}
		const slug = await this.insertItem(userId, { type: 'share', show });
		return { slug, userId, show };
	}

	@bindThis
	public async hasBattle(userId: MiUser['id']): Promise<boolean> {
		const items = await this.registryItemsRepository.find({ where: { userId, domain: DOMAIN } });
		return items.some(x => x.value?.type === 'battle');
	}

	// 共有と、自分が作った対決をすべて消す
	@bindThis
	public async removeShare(userId: MiUser['id']): Promise<void> {
		await this.registryItemsRepository.delete({ userId, domain: DOMAIN });
	}

	@bindThis
	public async saveBattle(userId: MiUser['id'], targetSlug: string): Promise<string> {
		const items = await this.registryItemsRepository.find({ where: { userId, domain: DOMAIN } });
		const current = items.find(x => x.value?.type === 'battle' && x.value.target === targetSlug);
		return current?.key ?? await this.insertItem(userId, { type: 'battle', target: targetSlug });
	}

	@bindThis
	public battleNumbers(stats: RecapStats) {
		return {
			notes: stats.notes.total,
			activeDays: stats.active.days,
			illust: stats.illust.count,
			popular: stats.popular?.reactions ?? 0,
			buzz: stats.buzz.count,
			followers: stats.follow.followers,
			reactions: stats.notes.reactionsReceived,
		};
	}

	//#endregion
}
