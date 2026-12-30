/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// recap/* の応答の形(API の res は object なので、ここで持つ)

import type * as Misskey from 'misskey-js';

export type RecapShowOptions = { numbers: boolean; notes: boolean; names: boolean };
export type RecapPerson = { user: Misskey.entities.UserLite; count: number };
export type RecapReaction = { reaction: string; count: number; url: string | null };

export type RecapData = {
	year: number;
	user: Misskey.entities.UserLite;
	notes: { total: number; renotes: number; days: number; months: number[]; weekdays: number[]; hours: number[]; chatSent: number; reactionsReceived: number } | null;
	active: { days: number; months: number[]; longestStreak: number } | null;
	content: boolean;
	firstNote: Misskey.entities.Note | null;
	popular: { note: Misskey.entities.Note | null; reactions: number } | null;
	illust: { count: number; images: { url: string; noteId: string }[] } | null;
	seen: RecapPerson[] | null;
	talked: RecapPerson[] | null;
	givers: RecapPerson[] | null;
	given: RecapReaction[] | null;
	received: RecapReaction[] | null;
	buzz: { count: number; firstNote: Misskey.entities.Note | null } | null;
	follow: { followers: number; following: number; followersByMonth: number[]; followingByMonth: number[] } | null;
	tags: { tag: string; count: number }[] | null;
};

export type RecapMine = {
	data: RecapData;
	share: { slug: string; show: RecapShowOptions } | null;
	hasBattle: boolean;
};
export type RecapShared = { data: RecapData; isOwner: boolean; canBattle: boolean };
export type RecapBattleSide = { user: Misskey.entities.UserLite; numbers: Record<RecapBattleKey, number> };
export type RecapBattleKey = 'notes' | 'activeDays' | 'illust' | 'popular' | 'buzz' | 'followers' | 'reactions';
export type RecapBattle = { owner: RecapBattleSide; challenger: RecapBattleSide; ownerSlug: string };
