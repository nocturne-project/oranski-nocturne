<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Teleport to="body">
	<div class="rcp" :style="{ zIndex, background: scene.bg }" role="dialog" aria-modal="true" :aria-label="i18n.ts._recap.title">
		<div v-if="wide" class="rcpSide">
			<button class="_button rcpBtn on" type="button">{{ i18n.ts._recap.navRecap }}</button>
			<button v-if="owner" class="_button rcpBtn" type="button" @click="share">{{ i18n.ts._recap.navShare }}</button>
			<button v-if="battleable" class="_button rcpBtn" type="button" @click="emit('battle')">{{ i18n.ts._recap.navBattle }}</button>
		</div>
		<div class="rcpMain">
			<div class="rcpTop">
				<div class="rcpSegs" aria-hidden="true">
					<div v-for="(s, i) in scenes" :key="s.key" class="rcpSeg"><div :style="{ width: i < index ? '100%' : i === index ? `${Math.min(100, elapsed / s.dur * 100)}%` : '0%' }"></div></div>
				</div>
				<div class="rcpHead">
					<span>{{ i18n.ts._recap.title }}</span>
					<button class="_button rcpClose" type="button" :aria-label="i18n.ts.close" @click="emit('close')"><i class="ti ti-x"></i></button>
				</div>
			</div>

			<div class="rcpStage">
				<section v-for="(s, i) in scenes" :key="s.key" class="sc" :class="[`t-${s.anim}`, { on: i === shown, up: i < shown, shake: s.shake }]" :inert="i !== shown">
					<span class="fxl" aria-hidden="true">
						<i v-for="(p, k) in s.particles" :key="k" :class="p.cls" :style="p.style">
							<template v-if="p.text">{{ p.text }}</template>
							<svg v-else-if="p.shape === 'heart'" viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z"/></svg>
							<svg v-else-if="p.shape === 'popper'" viewBox="0 0 64 64" width="100%" height="100%"><path d="M6 60 24 18l22 22z" fill="#f0c674"/><path d="M13 44l8 8M19 30l16 16" stroke="#b88fdc" stroke-width="5"/><ellipse cx="35" cy="29" rx="16" ry="5" transform="rotate(45 35 29)" fill="#fff6c9"/></svg>
							<svg v-else-if="p.shape === 'ribbon'" viewBox="0 0 24 90" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M12 2C-4 16 28 28 12 44S-4 72 12 88"/></svg>
						</i>
					</span>
					<span class="light" aria-hidden="true"></span>
					<div v-if="s.key !== 'intro'" class="rcpTitle">
						<template v-for="(c, k) in chars(s.title)" :key="k"><br v-if="c === '\n'"/><span v-else class="ch" :style="{ animationDelay: `${0.35 + 0.045 * k}s` }">{{ c }}</span></template>
					</div>

					<div v-if="s.key === 'intro'" class="rcpCol center">
						<div class="rcpMuted big">{{ i18n.ts._recap.introYear }}</div>
						<div class="rcpHero">{{ i18n.ts._recap.introTitle }}</div>
						<div class="rcpIntroIcon"><MkAvatar class="rcpAvatarL" :user="data.user"/></div>
						<div class="rcpMuted">{{ i18n.ts._recap.about3min }}</div>
					</div>

					<div v-else-if="s.key === 'notes' && data.notes" class="rcpCol">
						<div class="rcpBig"><span class="num" style="font-size: 96px">{{ num(data.notes.total) }}</span><span>{{ i18n.ts._recap.unitNotes }}</span></div>
						<div v-if="data.notes.total > 0" class="rcpGold">{{ i18n.tsx._recap.busiestMonth({ month: argmax(data.notes.months) + 1 }) }}</div>
						<div>
							<RecapBars :values="data.notes.months" :labels="monthLabels" :height="110" :label="i18n.ts._recap.chartMonths"/>
							<div class="rcpAxis">{{ i18n.ts._recap.axisMonth }}</div>
						</div>
						<div class="rcpChips">
							<span>{{ i18n.ts._recap.renote }} {{ num(data.notes.renotes) }}</span>
							<span>{{ i18n.ts._recap.gotReactions }} {{ num(data.notes.reactionsReceived) }}</span>
							<span>{{ i18n.tsx._recap.postedDays({ n: num(data.notes.days) }) }}</span>
							<span>{{ i18n.ts._recap.chatSent }} {{ num(data.notes.chatSent) }}</span>
						</div>
					</div>

					<div v-else-if="s.key === 'when' && data.notes" class="rcpCol">
						<div class="rcpGold">{{ i18n.tsx._recap.busiestTime({ weekday: weekdayNames[argmax(data.notes.weekdays)], hour: argmax(data.notes.hours) }) }}</div>
						<div><RecapBars :values="data.notes.weekdays" :labels="weekdayShort" :height="120" :label="i18n.ts._recap.chartWeekdays"/></div>
						<div>
							<RecapBars :values="data.notes.hours" :labels="hourLabels" :height="120" :label="i18n.ts._recap.chartHours"/>
							<div class="rcpAxis">{{ i18n.ts._recap.axisHour }}</div>
						</div>
					</div>

					<div v-else-if="s.key === 'active' && data.active" class="rcpCol">
						<div class="rcpBig"><span class="num" style="font-size: 104px">{{ num(data.active.days) }}</span><span>{{ i18n.ts._recap.unitDays }}</span></div>
						<div class="rcpGold">{{ i18n.tsx._recap.activeMonth({ month: argmax(data.active.months) + 1 }) }}</div>
						<div>
							<RecapBars :values="data.active.months" :labels="monthLabels" :height="120" :label="i18n.ts._recap.chartActive"/>
							<div class="rcpAxis">{{ i18n.ts._recap.axisMonth }}</div>
						</div>
						<div class="rcpChips">
							<span>{{ i18n.tsx._recap.yearRatio({ n: Math.round(data.active.days / 365 * 100) }) }}</span>
							<span>{{ i18n.tsx._recap.streak({ n: data.active.longestStreak }) }}</span>
						</div>
					</div>

					<div v-else-if="s.key === 'first' && data.firstNote" class="rcpCol">
						<div class="rcpBig"><span class="num" style="font-size: 84px">{{ dateTime(data.firstNote.createdAt).monthDay }}</span><span>{{ dateTime(data.firstNote.createdAt).time }}</span></div>
						<RecapNote :note="data.firstNote"/>
					</div>

					<div v-else-if="s.key === 'popular' && data.popular?.note" class="rcpCol">
						<div class="rcpBig gold"><span class="num" style="font-size: 96px">{{ num(data.popular.reactions) }}</span><span>{{ i18n.ts._recap.unitReactions }}</span></div>
						<RecapNote :note="data.popular.note"/>
					</div>

					<div v-else-if="s.key === 'illust' && data.illust" class="rcpCol">
						<div class="rcpBig gold"><span class="num" style="font-size: 96px">{{ num(data.illust.count) }}</span><span>{{ i18n.ts._recap.unitPictures }}</span></div>
						<div class="g rcpGrid3">
							<img v-for="img in data.illust.images" :key="img.url" :src="img.url" alt=""/>
						</div>
						<button class="_button rcpBtn" type="button" @click="openFiles">{{ i18n.tsx._recap.seeAllPictures({ n: num(data.illust.count) }) }}</button>
					</div>

					<div v-else-if="(s.key === 'seen' || s.key === 'talked' || s.key === 'givers') && data[s.key]?.length" class="rcpCol">
						<div class="rcpCol center tight">
							<MkAvatar class="rcpAvatarXL" :user="data[s.key]![0].user"/>
							<div class="rcpName"><MkUserName :user="data[s.key]![0].user" :nowrap="true"/></div>
							<div class="rcpBig gold"><span class="num" style="font-size: 64px">{{ num(data[s.key]![0].count) }}</span><span>{{ i18n.ts._recap.unitTimes }}</span></div>
							<div class="rcpMuted small">{{ personHint[s.key] }}</div>
						</div>
						<div class="rcpCol tight">
							<div v-for="(p, k) in data[s.key]!.slice(1)" :key="p.user.id" class="r rcpRow">
								<b>{{ k + 2 }}</b>
								<MkAvatar class="rcpAvatarS" :user="p.user"/>
								<span class="rcpRowName"><MkUserName :user="p.user" :nowrap="true"/></span>
								<em>{{ i18n.tsx._recap.times({ n: num(p.count) }) }}</em>
							</div>
						</div>
					</div>

					<div v-else-if="s.key === 'reactions'" class="rcpCol loose">
						<div v-for="group in reactionGroups" :key="group.label" class="rcpCol tight">
							<div class="rcpMuted small">{{ group.label }}</div>
							<div class="rcpTopReaction" :style="{ color: group.color }">
								<span class="rcpEmojiL"><MkReactionIcon :reaction="group.list[0].reaction" :emojiUrl="group.list[0].url ?? undefined"/></span>
								<div class="rcpBig"><span class="num" style="font-size: 44px; color: inherit">{{ num(group.list[0].count) }}</span><span>{{ i18n.ts._recap.unitTimes }}</span></div>
							</div>
							<div v-for="r in group.list.slice(1)" :key="r.reaction" class="rcpBarRow">
								<span class="rcpEmojiS"><MkReactionIcon :reaction="r.reaction" :emojiUrl="r.url ?? undefined"/></span>
								<div><div class="bar" :style="{ width: `${r.count / group.list[0].count * 100}%`, background: group.color }"></div></div>
								<em>{{ i18n.tsx._recap.times({ n: num(r.count) }) }}</em>
							</div>
						</div>
					</div>

					<div v-else-if="s.key === 'buzz' && data.buzz" class="rcpCol">
						<div class="rcpStar"><i class="ti ti-star-filled" aria-hidden="true"></i></div>
						<div class="rcpBig gold center"><span class="num" style="font-size: 128px">{{ num(data.buzz.count) }}</span><span>{{ i18n.ts._recap.unitCount }}</span></div>
						<RecapNote v-if="data.buzz.firstNote" :note="data.buzz.firstNote" :badge="i18n.ts._recap.firstBuzz"/>
					</div>

					<div v-else-if="s.key === 'follow' && data.follow" class="rcpCol">
						<div class="rcpPair">
							<div>
								<div class="rcpMuted small">{{ i18n.ts.followers }}</div>
								<div class="rcpBig"><span class="num" style="font-size: 56px">+{{ num(data.follow.followers) }}</span><span>{{ i18n.ts._recap.unitPeople }}</span></div>
							</div>
							<div>
								<div class="rcpMuted small">{{ i18n.ts.following }}</div>
								<div class="rcpBig gold"><span class="num" style="font-size: 56px">+{{ num(data.follow.following) }}</span><span>{{ i18n.ts._recap.unitPeople }}</span></div>
							</div>
						</div>
						<div>
							<svg role="img" :aria-label="i18n.ts._recap.chartFollow" viewBox="0 0 288 130" style="display: block; width: 100%">
								<polyline :points="linePoints(data.follow.followersByMonth)" fill="none" stroke="#b88fdc" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
								<polyline :points="linePoints(data.follow.followingByMonth)" fill="none" stroke="#f0c674" stroke-width="4" stroke-dasharray="3 7" stroke-linecap="round"/>
								<text v-for="m in 12" :key="m" :x="(m - 1) * 24 + 12" y="128" text-anchor="middle" font-size="10" fill="#b9b1c8">{{ m }}</text>
							</svg>
							<div class="rcpLegend"><span><b style="color: #b88fdc">{{ i18n.ts._recap.solidLine }}</b> {{ i18n.ts.followers }} <b style="color: #f0c674; margin-left: 1em">{{ i18n.ts._recap.dottedLine }}</b> {{ i18n.ts.following }}</span><span>{{ i18n.ts._recap.axisMonth }}</span></div>
						</div>
					</div>

					<div v-else-if="s.key === 'tags' && data.tags?.length" class="rcpCol">
						<div class="rcpTag"><span class="num">#{{ data.tags[0].tag }}</span></div>
						<div class="rcpGold center">{{ i18n.tsx._recap.times({ n: num(data.tags[0].count) }) }}</div>
						<div class="g rcpTags">
							<span v-for="t in data.tags.slice(1)" :key="t.tag">#{{ t.tag }} <em>{{ num(t.count) }}</em></span>
						</div>
					</div>

					<div v-else-if="s.key === 'summary'" class="rcpCol tight">
						<div class="g rcpGrid2">
							<div v-for="item in summary" :key="item.label" class="rcpCard">
								<div>{{ item.label }}</div>
								<strong>{{ item.value }}</strong>
							</div>
						</div>
						<template v-if="owner">
							<button class="_button rcpBtn primary" type="button" @click="share"><i class="ti ti-link"></i> {{ i18n.ts._recap.issueUrl }}</button>
							<button class="_button rcpBtn" type="button" @click="post"><i class="ti ti-pencil"></i> {{ i18n.ts._recap.postNote }}</button>
						</template>
					</div>
				</section>
			</div>

			<div class="rcpBottom">
				<span class="rcpTime">{{ clock(position) }} / {{ clock(total) }}</span>
				<div class="rcpControls">
					<div><button class="_button rcpRound" type="button" :aria-label="i18n.ts._recap.soundToggle" :aria-pressed="!muted" @click="toggleSound"><i class="ti" :class="muted ? 'ti-volume-off' : 'ti-volume'"></i></button><span>{{ muted ? i18n.ts._recap.soundOff : i18n.ts._recap.soundOn }}</span></div>
					<div><button class="_button rcpRound" type="button" :aria-label="i18n.ts._recap.prev" @click="go(index - 1)"><i class="ti ti-player-skip-back-filled"></i></button><span>{{ i18n.ts._recap.prev }}</span></div>
					<div><button class="_button rcpRound main" type="button" :aria-label="playing ? i18n.ts._recap.pause : i18n.ts._recap.play" @click="toggle"><i class="ti" :class="playing ? 'ti-player-pause-filled' : 'ti-player-play-filled'"></i></button><span>{{ playing ? i18n.ts._recap.pause : i18n.ts._recap.play }}</span></div>
					<div><button class="_button rcpRound" type="button" :aria-label="i18n.ts._recap.next" @click="next"><i class="ti ti-player-skip-forward-filled"></i></button><span>{{ i18n.ts._recap.next }}</span></div>
				</div>
			</div>
		</div>
		<div v-if="wide" class="rcpSide right">
			<div class="rcpList">
				<button v-for="(s, i) in scenes" :key="s.key" class="_button" :class="{ on: i === index }" type="button" @click="go(i)">
					<span>{{ s.name }}</span><span>{{ clock(starts[i]) }}</span>
				</button>
			</div>
		</div>
	</div>
</Teleport>
</template>

<script lang="ts" setup>
import { computed, onDeactivated, onMounted, onUnmounted, ref } from 'vue';
import { RecapMusic } from './recap-music.js';
import { particlesFor } from './recap-fx.js';
import type { RecapFx } from './recap-fx.js';
import { argmax, clock, dateTime, num } from './recap-format.js';
import RecapBars from './RecapBars.vue';
import RecapNote from './RecapNote.vue';
import type { RecapData, RecapReaction } from './recap-types.js';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import { userPage } from '@@/js/user.js';

type SceneKey = 'intro' | 'notes' | 'when' | 'active' | 'first' | 'popular' | 'illust' | 'seen' | 'talked' | 'reactions' | 'givers' | 'buzz' | 'follow' | 'tags' | 'summary';

const props = withDefaults(defineProps<{
	data: RecapData;
	owner?: boolean;
	battleable?: boolean;
}>(), {
	owner: false,
	battleable: false,
});

const emit = defineEmits<{
	(ev: 'close'): void;
	(ev: 'finished'): void;
	(ev: 'share'): void;
	(ev: 'post'): void;
	(ev: 'battle'): void;
}>();

const router = useRouter();
const zIndex = os.claimZIndex('high');
const t = i18n.ts._recap;

const monthLabels = Array.from({ length: 12 }, (_, i) => String(i + 1));
const hourLabels = Array.from({ length: 24 }, (_, i) => i % 3 === 0 ? String(i) : '');
const weekdayShort = [...i18n.ts._recap.weekdayLetters];
const weekdayNames = weekdayShort.map(w => i18n.tsx._recap.weekday({ d: w }));
const personHint = { seen: t.seenHint, talked: t.talkedHint, givers: t.giversHint };

const summary = computed(() => {
	const d = props.data;
	const list: { label: string; value: string }[] = [];
	const add = (label: string, value: string | null | undefined) => {
		if (value) list.push({ label, value });
	};
	add(t.sumNotes, d.notes && num(d.notes.total));
	add(t.sumPictures, d.illust && i18n.tsx._recap.pictures({ n: num(d.illust.count) }));
	add(t.sumActive, d.active && i18n.tsx._recap.days({ n: num(d.active.days) }));
	add(t.sumTime, d.notes && d.notes.total > 0 ? i18n.tsx._recap.shortTime({ weekday: weekdayNames[argmax(d.notes.weekdays)], hour: argmax(d.notes.hours) }) : null);
	add(t.sumPopular, d.popular && d.popular.reactions > 0 ? num(d.popular.reactions) : null);
	add(t.sumTalked, d.talked?.[0] && (d.talked[0].user.name || d.talked[0].user.username));
	add(t.sumBuzz, d.buzz && i18n.tsx._recap.count({ n: num(d.buzz.count) }));
	add(t.sumFollowers, d.follow && `+${i18n.tsx._recap.people({ n: num(d.follow.followers) })}`);
	add(t.sumTag, d.tags?.[0] && `#${d.tags[0].tag}`);
	add(t.sumGiver, d.givers?.[0] && (d.givers[0].user.name || d.givers[0].user.username));
	return list;
});

const reactionGroups = computed(() => [
	{ label: t.givenMost, color: '#b88fdc', list: props.data.given ?? [] },
	{ label: t.receivedMost, color: '#f0c674', list: props.data.received ?? [] },
].filter((g): g is { label: string; color: string; list: RecapReaction[] } => g.list.length > 0));

// 画面案の順番・長さ・背景・入り方。記録が無い(見せない)場面は飛ばす
const scenes = (() => {
	const d = props.data;
	const all: { key: SceneKey; show: boolean; dur: number; bg: string; anim: string; fx: RecapFx; title: string; name: string; shake?: boolean }[] = [
		{ key: 'intro', show: true, dur: 5, bg: '#2b2240', anim: 'zoom', fx: 'spin', title: '', name: t.sceneIntro },
		{ key: 'notes', show: d.notes != null, dur: 12, bg: '#1f1d26', anim: 'cube', fx: 'rings', title: t.titleNotes, name: t.titleNotes, shake: true },
		{ key: 'when', show: (d.notes?.total ?? 0) > 0, dur: 12, bg: '#1f1d26', anim: 'flip', fx: 'eq', title: t.titleWhen, name: t.titleWhen },
		{ key: 'active', show: (d.active?.days ?? 0) > 0, dur: 12, bg: '#1d1c33', anim: 'rise', fx: 'bubbles', title: t.titleActive, name: t.titleActive },
		{ key: 'first', show: d.firstNote != null, dur: 12, bg: '#25213f', anim: 'sunrise', fx: 'sun', title: t.titleFirst, name: t.titleFirst },
		{ key: 'popular', show: d.popular?.note != null, dur: 12, bg: '#322640', anim: 'pop', fx: 'confetti', title: t.titlePopular, name: t.titlePopular, shake: true },
		{ key: 'illust', show: (d.illust?.images.length ?? 0) > 0, dur: 14, bg: '#2a2436', anim: 'iris', fx: 'shoot', title: t.titleIllust, name: t.titleIllust },
		{ key: 'seen', show: (d.seen?.length ?? 0) > 0, dur: 12, bg: '#211f38', anim: 'spot', fx: 'spot', title: t.titleSeen, name: t.nameSeen },
		{ key: 'talked', show: (d.talked?.length ?? 0) > 0, dur: 12, bg: '#2d2438', anim: 'left', fx: 'collide', title: t.titleTalked, name: t.titleTalked },
		{ key: 'reactions', show: reactionGroups.value.length > 0, dur: 14, bg: '#2f2740', anim: 'drop', fx: 'words', title: t.titleReactions, name: t.titleReactions },
		{ key: 'givers', show: (d.givers?.length ?? 0) > 0, dur: 12, bg: '#221e3a', anim: 'roll', fx: 'hearts', title: t.titleGivers, name: t.nameGivers },
		{ key: 'buzz', show: (d.buzz?.count ?? 0) > 0, dur: 12, bg: '#2f2146', anim: 'star', fx: 'sparks', title: t.titleBuzz, name: t.nameBuzz },
		{ key: 'follow', show: ((d.follow?.followers ?? 0) + (d.follow?.following ?? 0)) > 0, dur: 14, bg: '#1f1d26', anim: 'wipe', fx: 'streaks', title: t.titleFollow, name: t.titleFollow },
		{ key: 'tags', show: (d.tags?.length ?? 0) > 0, dur: 9, bg: '#2a2440', anim: 'vortex', fx: 'orbit', title: t.titleTags, name: t.titleTags },
		{ key: 'summary', show: true, dur: 16, bg: '#2b2240', anim: 'curtain', fx: 'party', title: t.titleSummary, name: t.titleSummary },
	];
	return all.filter(s => s.show).map(s => ({ ...s, particles: particlesFor(s.fx) }));
})();

const starts = scenes.map((_, i) => scenes.slice(0, i).reduce((a, s) => a + s.dur, 0));
const total = scenes.reduce((a, s) => a + s.dur, 0);

const index = ref(0);
const shown = ref(-1);
const elapsed = ref(0);
const playing = ref(true);
const muted = ref(false);
const wide = ref(window.innerWidth >= 1000);
const scene = computed(() => scenes[index.value]);
const position = computed(() => starts[index.value] + Math.min(elapsed.value, scene.value.dur));

let music: RecapMusic | null = null;
let timer: number | null = null;
let last = 0;
let finished = false;
let endTimer: number | null = null;

const chars = (title: string) => Array.from(title);

function linePoints(months: number[]): string {
	// これから来る月は描かない
	const now = new Date();
	const until = now.getFullYear() > 2026 ? 12 : now.getMonth() + 1;
	let sum = 0;
	const max = Math.max(1, props.data.follow ? Math.max(props.data.follow.followers, props.data.follow.following) : 1);
	return months.slice(0, until).map((v, i) => {
		sum += v;
		return `${i * 24 + 12},${(108 - sum / max * 100).toFixed(1)}`;
	}).join(' ');
}

function go(i: number) {
	const to = Math.max(0, Math.min(scenes.length - 1, i));
	const changed = to !== index.value;
	index.value = to;
	shown.value = to;
	elapsed.value = 0;
	finished = false;
	cancelEnd();
	if (changed) music?.whoosh(to, to === scenes.length - 1);
}

function next() {
	if (index.value < scenes.length - 1) {
		go(index.value + 1);
	} else {
		end();
	}
}

function end() {
	if (finished) return;
	finished = true;
	pause();
	// まとめを少し見せてから知らせる。場面を移ったら取り消す
	endTimer = window.setTimeout(() => emit('finished'), 3000);
}

function cancelEnd() {
	if (endTimer != null) window.clearTimeout(endTimer);
	endTimer = null;
}

function pause() {
	playing.value = false;
	music?.pause();
}

function toggle() {
	if (playing.value) {
		pause();
	} else {
		if (finished) go(0);
		playing.value = true;
		music?.start();
	}
}

function toggleSound() {
	muted.value = !muted.value;
	music?.setMuted(muted.value);
}

function tick() {
	const now = performance.now();
	const dt = (now - last) / 1000;
	last = now;
	if (!playing.value) return;
	elapsed.value += Math.min(dt, 0.5);
	if (elapsed.value < scene.value.dur) return;
	if (index.value < scenes.length - 1) {
		go(index.value + 1);
	} else {
		elapsed.value = scene.value.dur;
		end();
	}
}

function share() {
	pause();
	emit('share');
}

function post() {
	pause();
	emit('post');
}

function openFiles() {
	emit('close');
	router.pushByPath(userPage(props.data.user, 'files'));
}

function onKeydown(ev: KeyboardEvent) {
	// 上に重なった投稿欄などの操作は拾わない
	if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, [contenteditable]')) return;
	if (ev.key === 'Escape') emit('close');
	else if (ev.key === 'ArrowRight') next();
	else if (ev.key === 'ArrowLeft') go(index.value - 1);
}

function onVisibility() {
	if (window.document.hidden) pause();
}

function onResize() {
	wide.value = window.innerWidth >= 1000;
}

// ページは KeepAlive で残るので、画面を離れたら閉じる(曲と body 上の画面を残さない)
onDeactivated(() => emit('close'));

onMounted(() => {
	try {
		music = new RecapMusic();
		music.start();
		music.whoosh(0, false);
	} catch {
		muted.value = true;
	}
	window.requestAnimationFrame(() => window.requestAnimationFrame(() => shown.value = index.value));
	last = performance.now();
	timer = window.setInterval(tick, 100);
	window.addEventListener('keydown', onKeydown);
	window.addEventListener('resize', onResize);
	window.document.addEventListener('visibilitychange', onVisibility);
});

onUnmounted(() => {
	cancelEnd();
	if (timer != null) window.clearInterval(timer);
	music?.dispose();
	window.removeEventListener('keydown', onKeydown);
	window.removeEventListener('resize', onResize);
	window.document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style lang="scss" src="./recap-motion.scss"></style>
<style lang="scss" src="./recap-player.scss"></style>
