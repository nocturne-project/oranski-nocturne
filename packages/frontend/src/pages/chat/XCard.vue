<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<template v-if="meta.type === 'dice'">
		<div :class="$style.label">{{ who }}がサイコロを振りました</div>
		<div :class="$style.dice">
			<div v-for="(v, i) in meta.values" :key="i" :class="$style.die">
				<div v-if="meta.faces === 6" :class="$style.pips">
					<span v-for="p in 9" :key="p" :class="{ [$style.pip]: PIPS[v - 1].includes(p) }"></span>
				</div>
				<span v-else>{{ v }}</span>
			</div>
		</div>
		<div :class="$style.big">{{ meta.values.length > 1 ? '合計 ' : '' }}{{ sum }}</div>
	</template>

	<template v-else-if="meta.type === 'roulette'">
		<div :class="$style.label">{{ who }}がルーレットを回しました</div>
		<div :class="$style.wheelWrap">
			<div :class="$style.pointer"></div>
			<svg :class="$style.wheel" :style="wheelStyle" viewBox="-100 -100 200 200" role="img" :aria-label="spun ? `当たりは ${meta.items[meta.winner]}` : 'ルーレット'">
				<g v-for="(item, i) in meta.items" :key="i" :data-slice="i" :opacity="spun && Number(i) !== meta.winner ? 0.35 : 1">
					<path :d="rouletteSlicePath(meta.items.length, Number(i), 98)" :fill="COLORS[Number(i) % COLORS.length]" :class="{ [$style.winSlice]: spun && Number(i) === meta.winner }"/>
					<text :transform="`rotate(${(Number(i) + 0.5) * 360 / meta.items.length - 90})`" x="92" y="0" text-anchor="end" dominant-baseline="central" :font-size="meta.items.length > 12 ? 10 : 13" :class="$style.sliceText">{{ rouletteLabel(item) }}</text>
				</g>
			</svg>
		</div>
		<div v-if="spun" :class="$style.big">当たり: {{ meta.items[meta.winner] }}</div>
		<div v-else :class="$style.label">回っています…</div>
		<ul :class="$style.legend">
			<li v-for="(item, i) in meta.items" :key="i" :class="{ [$style.winRow]: spun && Number(i) === meta.winner }">
				<span :class="$style.swatch" :style="{ background: COLORS[Number(i) % COLORS.length] }"></span>
				<span :class="$style.legendText">{{ item }}</span>
			</li>
		</ul>
	</template>

	<template v-else-if="meta.type === 'janken'">
		<div :class="$style.label">{{ meta.finished ? `じゃんけんの結果（${Object.keys(meta.choices).length}人）` : `じゃんけん（${meta.chosenUserIds.length}/${meta.participantCount}人が出しました）` }}</div>
		<div v-if="meta.finished" :class="$style.results">
			<div v-for="(hand, userId) in meta.choices" :key="userId" :class="$style.result">
				<span :class="$style.hand">{{ HANDS[hand] }}</span>
				<span>{{ names[userId] ?? '…' }}</span>
				<b v-if="meta.winningHand === hand">勝ち</b>
			</div>
			<div v-if="meta.winningHand == null" :class="$style.label">{{ Object.keys(meta.choices).length === 0 ? '誰も出しませんでした' : 'あいこ' }}</div>
		</div>
		<template v-else>
			<div v-if="myChoice == null" :class="$style.hands">
				<button v-for="(h, i) in HANDS" :key="h" class="_button" :class="$style.handButton" @click="act(i)">
					<span :class="$style.hand">{{ h }}</span><span>{{ ['グー', 'チョキ', 'パー'][i] }}</span>
				</button>
			</div>
			<div v-else :class="$style.label">{{ HANDS[myChoice] }} を出しました</div>
			<div :class="$style.label">全員が出すか、30秒たつと結果が出ます</div>
		</template>
	</template>

	<template v-else-if="meta.type === 'poll'">
		<div :class="$style.title">アンケート：{{ meta.question }}</div>
		<button v-for="(o, i) in meta.options" :key="i" class="_button" :class="[$style.option, { [$style.chosen]: myChoice === Number(i) }]" :disabled="meta.closed" @click="act(Number(i))">
			<span :class="$style.bar" :style="{ width: meta.total ? `${meta.counts[Number(i)] / meta.total * 100}%` : '0' }"></span>
			<span :class="$style.optionText">{{ o }}</span>
			<span :class="$style.optionText">{{ meta.counts[Number(i)] }}票</span>
		</button>
		<div :class="$style.label">{{ meta.total }}票 · {{ closesText }}</div>
	</template>
</div>
</template>

<script lang="ts" setup>
import { rouletteLabel, rouletteRotation, rouletteSlicePath } from '@@/js/chat-roulette.js';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { chatDateTime } from './chat-util.js';
import type { NormalizedChatMessage } from './room.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { ensureSignin } from '@/i.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';

const HANDS = ['✊', '✌️', '✋'];
const PIPS = [[5], [3, 7], [3, 5, 7], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
const COLORS = ['#c9a2ea', '#8fd3e8', '#ffd58a', '#f4a6b8', '#a8e6a1', '#b0b8ff'];

const $i = ensureSignin();

const props = defineProps<{
	message: NormalizedChatMessage | Misskey.entities.ChatMessage;
}>();

const meta = computed(() => (props.message as any).meta);
const who = computed(() => props.message.fromUserId === $i.id ? 'あなた' : (props.message.fromUser?.name || props.message.fromUser?.username || '相手'));
const sum = computed(() => meta.value.values.reduce((a: number, b: number) => a + b, 0));

// 配信には自分の選択が含まれないので、押した内容を手元に持つ
const chosen = ref<number | null>(null);
const myChoice = computed<number | null>(() => meta.value.myChoice ?? chosen.value);

let acting = false;

async function act(choice: number) {
	if (acting) return;
	acting = true;
	try {
		const result = await os.apiWithErrorDialog('chat/messages/act' as any, { messageId: props.message.id, choice } as any) as any;
		chosen.value = choice;
		if (result) (props.message as any).meta = result;
	} finally {
		acting = false;
	}
}

const names = ref<Record<string, string>>({});
watch(() => meta.value.finished, async (finished) => {
	if (meta.value.type !== 'janken' || !finished) return;
	const ids = Object.keys(meta.value.choices);
	if (ids.length === 0) return;
	const users = await misskeyApi('users/show', { userIds: ids });
	names.value = Object.fromEntries(users.map(u => [u.id, u.id === $i.id ? 'あなた' : (u.name || u.username)]));
}, { immediate: true });

const closesText = computed(() => meta.value.closed ? '締め切りました' : meta.value.closesAt ? `${chatDateTime(meta.value.closesAt)} まで` : '締め切りなし');

// ルーレット: 結果はサーバーが決めた winner。送られた直後だけ回して、同じ場所に止める
const fresh = prefer.s.animation && Date.now() - new Date(props.message.createdAt).getTime() < 8000;
const spun = ref(!fresh);
const rotated = ref(!fresh);
let timers: number[] = [];
if (meta.value.type === 'roulette' && fresh) {
	timers = [
		window.setTimeout(() => rotated.value = true, 50),
		window.setTimeout(() => spun.value = true, 3200),
	];
}
onBeforeUnmount(() => timers.forEach(t => window.clearTimeout(t)));

const wheelStyle = computed(() => {
	if (meta.value.type !== 'roulette') return {};
	return {
		transform: `rotate(${rotated.value ? rouletteRotation(meta.value.items.length, meta.value.winner) : 0}deg)`,
		transition: fresh ? 'transform 3s cubic-bezier(0.15, 0.8, 0.2, 1)' : 'none',
	};
});
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	width: 260px;
	max-width: 100%;
	box-sizing: border-box;
	padding: 14px;
	border-radius: 18px;
	background: var(--MI_THEME-panel);
	text-align: center;
}

.label {
	font-size: 12px;
	opacity: 0.75;
	overflow-wrap: anywhere;
}

.title {
	align-self: stretch;
	text-align: left;
	font-weight: bold;
	font-size: 14px;
}

.big {
	font-size: 20px;
	font-weight: bold;
	overflow-wrap: anywhere;
}

.dice {
	display: flex;
	gap: 14px;
}

.die {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 48px;
	height: 48px;
	box-sizing: border-box;
	border: solid 3px var(--MI_THEME-accent);
	border-radius: 10px;
	background: #fff;
	color: #222;
	font-weight: bold;
	font-size: 18px;
}

.pips {
	display: grid;
	grid-template-columns: repeat(3, 8px);
	grid-template-rows: repeat(3, 8px);
	gap: 3px;
}

.pip {
	border-radius: 100%;
	background: #222;
}

.wheelWrap {
	position: relative;
}

.wheel {
	display: block;
	width: 200px;
	height: 200px;
}

.sliceText {
	fill: #222;
	font-weight: bold;
}

.winSlice {
	stroke: var(--MI_THEME-fg);
	stroke-width: 4;
}

.legend {
	align-self: stretch;
	margin: 0;
	padding: 0;
	list-style: none;
	font-size: 12px;
	text-align: left;

	li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 2px 6px;
		border: solid 1px transparent;
		border-radius: 8px;
	}
}

.winRow {
	border-color: var(--MI_THEME-accent) !important;
	font-weight: bold;
}

.swatch {
	flex: none;
	width: 12px;
	height: 12px;
	border-radius: 3px;
}

.legendText {
	min-width: 0;
	overflow-wrap: anywhere;
}

.pointer {
	position: absolute;
	z-index: 1;
	top: -4px;
	left: calc(50% - 8px);
	border: solid 8px transparent;
	border-top: solid 14px var(--MI_THEME-fg);
	border-bottom: none;
}

.results {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 14px;
	font-size: 12px;

	b {
		color: var(--MI_THEME-accent);
	}
}

.result {
	display: flex;
	flex-direction: column;
	align-items: center;
}

.hand {
	font-size: 30px;
}

.hands {
	display: flex;
	gap: 8px;
}

.handButton {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	width: 70px;
	min-height: 64px;
	border-radius: 12px;
	background: var(--MI_THEME-buttonBg);
	font-size: 12px;
}

.option {
	position: relative;
	align-self: stretch;
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 8px;
	min-height: 44px;
	padding: 0 12px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 10px;
	overflow: clip;
	text-align: left;
}

.chosen {
	border-color: var(--MI_THEME-accent);
}

.bar {
	position: absolute;
	left: 0;
	top: 0;
	bottom: 0;
	background: var(--MI_THEME-accentedBg);
}

.optionText {
	position: relative;
}
</style>
