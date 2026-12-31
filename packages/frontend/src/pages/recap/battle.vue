<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<RecapSheet v-if="battle == null">
		<div :class="ui.icon"><i class="ti ti-bolt"></i></div>
		<template v-if="error">
			<div :class="ui.muted">{{ error === 'SIGNIN_REQUIRED' ? i18n.ts._recap.signinRequired : i18n.ts._recap.notFound }}</div>
			<button v-if="$i == null" class="_button" :class="ui.primary" type="button" @click="signin">{{ i18n.ts.login }}</button>
		</template>
		<template v-else>
			<MkLoading/>
			<div :class="ui.muted">{{ i18n.ts._recap.collecting }}</div>
		</template>
	</RecapSheet>
	<RecapSheet v-else-if="!started">
		<div :class="ui.title">{{ i18n.ts._recap.battleTitle }}</div>
		<div :class="$style.versus">
			<div v-for="side in sides" :key="side.user.id"><MkAvatar :class="ui.avatar" :user="side.user"/><MkUserName :user="side.user"/></div>
		</div>
		<button class="_button" :class="ui.primary" type="button" @click="start"><i class="ti ti-player-play-filled"></i> {{ i18n.ts._recap.battlePlay }}</button>
	</RecapSheet>
	<RecapSheet v-else>
		<div v-if="!revealed" :class="$style.intro">
			<div :class="$style.fighter"><MkAvatar :class="ui.avatar" :user="battle.owner.user"/><MkUserName :user="battle.owner.user"/></div>
			<div :class="$style.vs">VS</div>
			<div :class="[$style.fighter, $style.fromRight]"><MkAvatar :class="ui.avatar" :user="battle.challenger.user"/><MkUserName :user="battle.challenger.user"/></div>
		</div>
		<template v-else>
			<div :class="$style.confetti" aria-hidden="true"><i v-for="(c, i) in confetti" :key="i" :style="c"></i></div>
			<div :class="ui.title">{{ winner ? i18n.tsx._recap.battleWin({ name: winner.name || winner.username }) : i18n.ts._recap.battleDraw }}</div>
			<div :class="$style.score">{{ wins[0] }} {{ i18n.ts._recap.scoreTo }} {{ wins[1] }}</div>
			<div :class="$style.table">
				<div :class="$style.row">
					<span><MkUserName :user="battle.owner.user" :nowrap="true"/></span><span></span><span><MkUserName :user="battle.challenger.user" :nowrap="true"/></span>
				</div>
				<div v-for="row in rows" :key="row.label" :class="$style.row">
					<b :class="{ [$style.won]: row.a > row.b }">{{ num(row.a) }}</b>
					<span>{{ row.label }}</span>
					<b :class="{ [$style.won]: row.b > row.a }">{{ num(row.b) }}</b>
				</div>
			</div>
			<div :class="ui.muted">{{ i18n.ts._recap.battleUrl }}</div>
			<RecapUrl :value="url"/>
			<div :class="ui.note">{{ i18n.ts._recap.battleNoNames }}</div>
			<button v-if="$i != null" class="_button" :class="ui.primary" type="button" @click="post"><i class="ti ti-pencil"></i> {{ i18n.ts._recap.postNote }}</button>
			<button class="_button" :class="ui.button" type="button" @click="start">{{ i18n.ts._recap.again }}</button>
			<MkA to="/2026" class="_button" :class="ui.button">{{ i18n.ts._recap.seeMine }}</MkA>
		</template>
	</RecapSheet>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onDeactivated, onUnmounted, ref, watch } from 'vue';
import RecapSheet from '@/components/recap/RecapSheet.vue';
import RecapUrl from '@/components/recap/RecapUrl.vue';
import ui from '@/components/recap/recap-ui.module.scss';
import { RecapMusic } from '@/components/recap/recap-music.js';
import { num, recapUrl } from '@/components/recap/recap-format.js';
import type { RecapBattle, RecapBattleKey } from '@/components/recap/recap-types.js';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { pleaseLogin } from '@/utility/please-login.js';

const props = defineProps<{
	slug: string;
}>();

const battle = ref<RecapBattle | null>(null);
const error = ref<string | null>(null);
const started = ref(false);
const revealed = ref(false);
let music: RecapMusic | null = null;
let timers: number[] = [];

const url = computed(() => recapUrl(props.slug, true));
const sides = computed(() => battle.value ? [battle.value.owner, battle.value.challenger] : []);
const rows = computed(() => {
	const b = battle.value;
	if (b == null) return [];
	const t = i18n.ts._recap;
	const labels: [RecapBattleKey, string][] = [
		['notes', t.sumNotes], ['activeDays', t.sumActive], ['illust', t.sumPictures], ['popular', t.sumPopular],
		['buzz', t.sumBuzz], ['followers', t.sumFollowers], ['reactions', t.gotReactions],
	];
	return labels.map(([key, label]) => ({ label, a: b.owner.numbers[key], b: b.challenger.numbers[key] }));
});
const wins = computed(() => [rows.value.filter(r => r.a > r.b).length, rows.value.filter(r => r.b > r.a).length]);
const winner = computed(() => battle.value == null || wins.value[0] === wins.value[1] ? null : wins.value[0] > wins.value[1] ? battle.value.owner.user : battle.value.challenger.user);

const colors = ['#8fe3ff', '#f0c674', '#b88fdc', '#ff9ecf'];
const confetti = Array.from({ length: 60 }, (_, i) => ({
	left: `${(i * 37) % 100}%`,
	background: colors[i % 4],
	animationDelay: `${(i % 12) * 0.12}s`,
	animationDuration: `${2.4 + (i % 5) * 0.25}s`,
}));

function signin() {
	pleaseLogin({ path: `/2026/vs/${props.slug}` });
}

function stop() {
	for (const timer of timers) window.clearTimeout(timer);
	timers = [];
	music?.dispose();
	music = null;
}

async function load() {
	stop();
	battle.value = null;
	error.value = null;
	started.value = false;
	try {
		battle.value = await misskeyApi('recap/battle-show', { slug: props.slug }) as unknown as RecapBattle;
	} catch (err) {
		error.value = (err as { code?: string }).code ?? 'UNKNOWN';
	}
}

function start() {
	stop();
	started.value = true;
	revealed.value = false;
	try {
		music = new RecapMusic();
		music.start();
		music.whoosh(0, false);
	} catch {
		music = null;
	}
	timers.push(window.setTimeout(() => {
		revealed.value = true;
		music?.whoosh(5, true);
	}, 4500));
	// 曲は結果を見せたあと少しで止める
	timers.push(window.setTimeout(() => music?.pause(), 20000));
}

async function post() {
	music?.pause();
	await os.post({ initialText: `${i18n.ts._recap.battlePostText} #ふりかえり2026\n${url.value}`, instant: true });
}

watch(() => props.slug, load, { immediate: true });

onDeactivated(() => {
	stop();
	started.value = false;
	revealed.value = false;
});

onUnmounted(stop);

definePage(() => ({
	title: i18n.ts._recap.battleTitle,
	icon: 'ti ti-bolt',
}));
</script>

<style lang="scss" module>
.versus {
	display: flex;
	justify-content: space-around;
	gap: 12px;
	text-align: center;

	> div {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
		overflow-wrap: anywhere;
	}
}

.intro {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 16px;
	min-height: 360px;
	justify-content: center;
	overflow: hidden;
}

.fighter {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	font-weight: 700;
	animation: fromLeft .8s .2s both cubic-bezier(.2, 1.4, .4, 1);
}

.fromRight {
	animation-name: fromRight;
	animation-delay: 1s;
}

.vs {
	font-size: 56px;
	font-weight: 800;
	color: #f0c674;
	animation: slam .7s 1.8s both cubic-bezier(.3, 1.6, .5, 1);
}

.score {
	text-align: center;
	font-size: 48px;
	font-weight: 800;
	color: #f0c674;
}

.table {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
	gap: 8px;
	align-items: center;
	padding: 8px 12px;
	border-radius: 12px;
	background: #342f3f;
	text-align: center;

	> span {
		font-size: 12px;
		color: #b9b1c8;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	> b {
		font-size: 18px;
		color: #b9b1c8;
	}

	> .won {
		color: #f0c674;
	}
}

.confetti {
	position: fixed;
	inset: 0;
	pointer-events: none;
	overflow: hidden;
	z-index: 100;

	> i {
		position: absolute;
		top: -20px;
		width: 8px;
		height: 14px;
		animation: fall 3s both linear;
	}
}

@keyframes fromLeft { from { opacity: 0; transform: translateX(-200px); } }
@keyframes fromRight { from { opacity: 0; transform: translateX(200px); } }
@keyframes slam { from { opacity: 0; transform: scale(6); } }
@keyframes fall { to { transform: translateY(110vh) rotate(800deg); } }

@media (prefers-reduced-motion: reduce) {
	.fighter, .vs {
		animation: none;
	}

	.confetti {
		display: none;
	}
}
</style>
