/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// みつけるの「動画」タブ(音声を含む)の共通処理。
// 対象はローカル利用者の公開(public)ノートに添付された video/* と audio/* だけ。
// ホーム・フォロワー限定・指名、チャンネル投稿、チャットやドライブにあるだけのファイルは出さない。

import { In } from 'typeorm';
import type { NotesRepository, DriveFilesRepository, MiNote } from '@/models/_.js';
import type { MiUser } from '@/models/User.js';
import type { IdService } from '@/core/IdService.js';
import type { QueryService } from '@/core/QueryService.js';
import type { CacheService } from '@/core/CacheService.js';
import type { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { isUserRelated } from '@/misc/is-user-related.js';
import { shouldHideNoteByTime } from '@/misc/should-hide-note-by-time.js';

export type VideoHighlightDeps = {
	notesRepository: NotesRepository;
	driveFilesRepository: DriveFilesRepository;
	idService: IdService;
	queryService: QueryService;
	cacheService: CacheService;
	noteEntityService: NoteEntityService;
};

export type VideoHighlightOptions = {
	limit: number;
	offset?: number;
	sinceId?: string | null;
	untilId?: string | null;
	/** この中のノートだけを対象にする(おすすめ) */
	noteIds?: string[];
	/** reaction: リアクションの種類の数が多い順(イラストのランキングと同じ数え方)。new: 新しい順 */
	sort: 'new' | 'reaction';
};

type Candidate = {
	id: string;
	userId: string;
	replyUserId: string | null;
	renoteUserId: string | null;
	reactions: Record<string, number>;
	followersOnlyBefore: number | null;
	hiddenBefore: number | null;
};

export async function fetchVideoHighlightNotes(deps: VideoHighlightDeps, opts: VideoHighlightOptions, me: MiUser | null) {
	if (opts.noteIds != null && opts.noteIds.length === 0) return [];

	const query = deps.notesRepository.createQueryBuilder('note')
		.innerJoin('note.user', 'user')
		.leftJoin('note.reply', 'reply')
		.leftJoin('note.renote', 'renote')
		.leftJoin('reply.user', 'replyUser')
		.leftJoin('renote.user', 'renoteUser')
		.select('note.id', 'id')
		.addSelect('note.userId', 'userId')
		.addSelect('note.replyUserId', 'replyUserId')
		.addSelect('note.renoteUserId', 'renoteUserId')
		.addSelect('note.reactions', 'reactions')
		.addSelect('user.makeNotesFollowersOnlyBefore', 'followersOnlyBefore')
		.addSelect('user.makeNotesHiddenBefore', 'hiddenBefore')
		.where('note.visibility = \'public\'')
		.andWhere('note.userHost IS NULL')
		.andWhere('note.channelId IS NULL')
		.andWhere('note.fileIds != \'{}\'')
		.andWhere('user.isDeleted = FALSE')
		// 先に型の一覧で絞ってから、実際のファイル(削除・除外を反映)を確かめる
		.andWhere('EXISTS (SELECT 1 FROM unnest(note."attachedFileTypes") AS t WHERE t LIKE \'video/%\' OR t LIKE \'audio/%\')')
		.andWhere('EXISTS (SELECT 1 FROM drive_file AS f WHERE f.id = ANY(note."fileIds") AND (f.type LIKE \'video/%\' OR f.type LIKE \'audio/%\') AND f."excludedFromIllustrationHighlight" = FALSE)');

	if (opts.noteIds != null) query.andWhere('note.id IN (:...noteIds)', { noteIds: opts.noteIds });
	if (opts.sinceId != null) query.andWhere('note.id > :sinceId', { sinceId: opts.sinceId });
	if (opts.untilId != null) query.andWhere('note.id < :untilId', { untilId: opts.untilId });

	deps.queryService.generateBlockedHostQueryForNote(query);
	deps.queryService.generateSuspendedUserQueryForNote(query);

	const [candidates, mutedUserIds, blockerIds] = await Promise.all([
		query.getRawMany<Candidate>(),
		me ? deps.cacheService.userMutingsCache.fetch(me.id) : new Set<string>(),
		me ? deps.cacheService.userBlockedCache.fetch(me.id) : new Set<string>(),
	]);

	const visible = candidates.filter(note => {
		// 「過去の投稿をフォロワー限定・非公開にする」の対象は、公開ではないものとして扱う
		const createdAt = deps.idService.parse(note.id).date;
		if (shouldHideNoteByTime(note.followersOnlyBefore, createdAt)) return false;
		if (shouldHideNoteByTime(note.hiddenBefore, createdAt)) return false;
		if (me && isUserRelated(note, blockerIds)) return false;
		if (me && isUserRelated(note, mutedUserIds)) return false;
		return true;
	});

	const newerFirst = (a: Candidate, b: Candidate) => a.id > b.id ? -1 : a.id < b.id ? 1 : 0;
	const reactionCount = (note: Candidate) => Object.keys(note.reactions).length;
	visible.sort(opts.sort === 'reaction' ? (a, b) => reactionCount(b) - reactionCount(a) || newerFirst(a, b) : newerFirst);

	const offset = opts.offset ?? 0;
	const pageIds = visible.slice(offset, offset + opts.limit).map(note => note.id);
	if (pageIds.length === 0) return [];

	const rows: MiNote[] = await deps.notesRepository.createQueryBuilder('note')
		.where('note.id IN (:...pageIds)', { pageIds })
		.andWhere('note.visibility = \'public\'')
		.innerJoinAndSelect('note.user', 'user')
		.leftJoinAndSelect('note.channel', 'channel')
		.getMany();
	const byId = new Map(rows.map(note => [note.id, note]));
	const notes = pageIds.map(id => byId.get(id)).filter(note => note != null);

	const excluded = await deps.driveFilesRepository.find({
		where: { id: In(notes.flatMap(note => note.fileIds)), excludedFromIllustrationHighlight: true },
		select: { id: true },
	});

	// 返信先・引用元は埋め込まない(公開でない投稿のファイルが混ざらないようにする)
	const packed = await deps.noteEntityService.packManyWithFilteredFiles(notes, new Set(excluded.map(file => file.id)), me, { detail: false });
	// 返すのは動画・音声だけ(同じ投稿の画像は含めない)
	return packed.map(note => {
		const files = (note.files ?? []).filter(file => file.type.startsWith('video/') || file.type.startsWith('audio/'));
		return { ...note, files, fileIds: files.map(file => file.id) };
	}).filter(note => note.files.length > 0);
}
