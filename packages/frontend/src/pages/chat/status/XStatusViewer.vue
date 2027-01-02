<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" :style="{ zIndex }" role="dialog" aria-modal="true" @click.self="emit('closed')">
	<div :class="[$style.dots, { [$style.many]: list.length > 16 }]" role="img" :aria-label="i18n.tsx._chatStatus.position({ total: list.length, n: index + 1 })">
		<span v-for="(e, i) in list" :key="e.id" :class="[$style.dot, { [$style.current]: i === index }]"></span>
	</div>
	<div v-if="entry" :class="$style.card" @pointerdown="onDown" @pointerup="onUp">
		<video v-if="entry.media?.type === 'video'" :key="entry.media.url" :class="$style.media" :src="entry.media.url" autoplay muted loop playsinline></video>
		<img v-else-if="entry.media" :key="entry.media.url" :class="$style.media" :src="entry.media.url" alt="">
		<span v-if="entry.media" :class="$style.shade"></span>
		<div :class="$style.text">{{ entry.text }}</div>
		<button class="_button" :class="[$style.zone, $style.prev]" :aria-label="i18n.ts._chatStatus.older" :disabled="index === 0" @click="tap(-1)"></button>
		<button class="_button" :class="[$style.zone, $style.next]" :aria-label="i18n.ts._chatStatus.newer" :disabled="index === list.length - 1" @click="tap(1)"></button>
		<div :class="$style.head">
			<component :is="own ? 'div' : MkA" :class="$style.person" v-bind="own ? {} : { to: `/chat/profile/${user.id}` }" @click="own ? undefined : emit('closed')">
				<MkAvatar :class="$style.avatar" :user="user" :link="false" :preview="false"/>
				<div :class="$style.who">
					<div :class="$style.name">{{ own ? i18n.ts._chatStatus.me : user.name ?? user.username }}</div>
					<div :class="$style.date">{{ chatDateTime(postedAt(entry).toISOString()) }}</div>
				</div>
			</component>
			<button v-if="own" class="_button" :class="$style.iconButton" :aria-label="i18n.ts._chatStatus.deleteThis" :disabled="busy" @click="remove"><i class="ti ti-trash"></i></button>
			<button class="_button" :class="$style.iconButton" :aria-label="i18n.ts.close" @click="emit('closed')"><i class="ti ti-x"></i></button>
		</div>
		<div :class="$style.remain" :aria-label="i18n.tsx._chatStatus.remainingAria({ h: hours, m: minutes })">
			<span>{{ i18n.tsx._chatStatus.remaining({ h: hours, m: minutes }) }}</span>
			<span>{{ i18n.ts._chatStatus.disappearsIn24h }}</span>
		</div>
	</div>
	<div :class="$style.strip">
		<div :class="$style.thumbs">
			<button v-for="(e, i) in list" :key="e.id" :ref="el => setThumb(el, i)" class="_button" :class="$style.thumb" :aria-label="i18n.tsx._chatStatus.entryOf({ time: chatDateTime(postedAt(e).toISOString()) })" :aria-current="i === index" @click="index = i">
				<span :class="[$style.frame, { [$style.selected]: i === index }]">
					<video v-if="e.media?.type === 'video'" :class="$style.media" :src="`${e.media.url}#t=0.001`" preload="metadata" muted playsinline></video>
					<img v-else-if="e.media" :class="$style.media" :src="e.media.url" alt="">
					<span v-else :class="$style.thumbText">{{ e.text }}</span>
				</span>
				<span>{{ shortTime(postedAt(e)) }}</span>
			</button>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { STATUS_LIFETIME_MS, postedAt, shortTime } from './status-media.js';
import type { StatusEntry } from './status-media.js';
import { chatDateTime } from '../chat-util.js';
import MkA from '@/components/global/MkA.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = defineProps<{
	user: Misskey.entities.UserLite;
	/** 古い順 */
	entries: StatusEntry[];
	own: boolean;
}>();

const emit = defineEmits<{
	(ev: 'changed'): void;
	(ev: 'closed'): void;
}>();

// 削除の確認(high)が上に出るように、一段下に置く
const zIndex = os.claimZIndex('middle');
const now = ref(Date.now());
const list = ref([...props.entries]);
const index = ref(list.value.length - 1);
const busy = ref(false);
const entry = computed(() => list.value[index.value]);
const remain = computed(() => Math.max(0, new Date(entry.value?.expiresAt ?? 0).getTime() - now.value));
const hours = computed(() => Math.floor(remain.value / 3600000));
const minutes = computed(() => Math.floor(remain.value / 60000) % 60);

const thumbs: Element[] = [];

function setThumb(el: unknown, i: number) {
	if (el instanceof Element) thumbs[i] = el;
}

const showThumb = () => nextTick(() => thumbs[index.value]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
watch(index, showThumb);

function move(step: number) {
	index.value = Math.min(list.value.length - 1, Math.max(0, index.value + step));
}

// 左側・右側のタップに加えて、左右のスワイプでも前後へ移る
let downX: number | null = null;
let swiped = false;

function onDown(ev: PointerEvent) {
	swiped = false;
	downX = ev.clientX;
}

function onUp(ev: PointerEvent) {
	if (downX == null) return;
	const dx = ev.clientX - downX;
	downX = null;
	if (Math.abs(dx) > 40) {
		swiped = true;
		move(dx > 0 ? -1 : 1);
	}
}

function tap(step: number) {
	if (!swiped) move(step);
	swiped = false;
}

async function remove() {
	const target = entry.value;
	if (target == null || busy.value) return;
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._chatStatus.deleteConfirm });
	if (canceled) return;
	busy.value = true;
	try {
		await os.apiWithDialog('chat/status/delete' as any, { statusId: target.id } as any);
		list.value = list.value.filter(e => e.id !== target.id);
		index.value = Math.max(0, Math.min(index.value, list.value.length - 1));
		emit('changed');
		if (list.value.length === 0) emit('closed');
	} finally {
		busy.value = false;
	}
}

const onKey = (ev: KeyboardEvent) => {
	if (ev.key === 'Escape') emit('closed');
	if (ev.key === 'ArrowLeft') move(-1);
	if (ev.key === 'ArrowRight') move(1);
};
let timer: number;
onMounted(() => {
	showThumb();
	window.addEventListener('keydown', onKey);
	timer = window.setInterval(() => {
		now.value = Date.now();
		// 開いている間に期限が過ぎたものは外す
		if (list.value.some(e => new Date(e.expiresAt).getTime() <= now.value)) {
			// 古い方から消えるので、見ている一言は id で引き直す
			const viewing = entry.value?.id;
			list.value = list.value.filter(e => new Date(e.expiresAt).getTime() > now.value);
			const at = list.value.findIndex(e => e.id === viewing);
			index.value = at >= 0 ? at : 0;
			emit('changed');
			if (list.value.length === 0) emit('closed');
		}
	}, 1000);
});
onUnmounted(() => {
	window.removeEventListener('keydown', onKey);
	window.clearInterval(timer);
});
</script>

<style lang="scss" module>
.root {
	position: fixed;
	inset: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 14px;
	padding: max(12px, env(safe-area-inset-top)) 24px max(12px, env(safe-area-inset-bottom));
	background: rgba(10, 4, 20, 0.88);
	color: #fff;
	touch-action: manipulation;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.dots {
	display: flex;
	flex: none;
	justify-content: center;
	gap: 10px;
}

.dot {
	width: 10px;
	height: 10px;
	border-radius: 999px;
	background: rgba(255, 255, 255, 0.3);
}

.current {
	background: #fff;
}

.many {
	gap: 4px;

	> .dot {
		width: 7px;
		height: 7px;
	}
}

.card {
	position: relative;
	flex: 0 1 608px;
	min-height: 0;
	width: min(100%, 342px);
	overflow: hidden;
	border-radius: 28px;
	// 文字だけの一言の背景
	background: linear-gradient(160deg, #3a2560, #1e1232);
	isolation: isolate;
	touch-action: pan-y;
}

.media {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.shade {
	position: absolute;
	inset: 0;
	background: rgba(12, 6, 24, 0.28);
}

.text {
	position: absolute;
	top: 44%;
	left: 18px;
	right: 18px;
	transform: translateY(-50%);
	text-align: center;
	overflow-wrap: anywhere;
	font-size: 30px;
	font-weight: bold;
	line-height: 1.4;
	text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9), 0 0 16px rgba(0, 0, 0, 0.85);
}

.zone {
	position: absolute;
	top: 84px;
	bottom: 76px;
	width: 38%;
}

.prev {
	left: 0;
}

.next {
	right: 0;
}

.head {
	position: absolute;
	top: 12px;
	left: 0;
	right: 0;
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 10px 14px;
	background: rgba(12, 6, 24, 0.6);
}

.person {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 10px;
	color: #fff;

	&:hover {
		text-decoration: none;
	}
}

.avatar {
	width: 40px;
	height: 40px;
}

.who {
	flex: 1;
	min-width: 0;
}

.name {
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 15px;
	font-weight: bold;
}

.date {
	font-size: 12px;
}

.iconButton {
	flex: none;
	width: 44px;
	height: 44px;
	text-align: center;
	color: #fff;
	font-size: 20px;
}

.remain {
	position: absolute;
	bottom: 0;
	left: 0;
	right: 0;
	display: flex;
	justify-content: space-between;
	gap: 8px;
	padding: 10px 18px 14px;
	background: rgba(12, 6, 24, 0.72);
	font-size: 12px;
}

.strip {
	flex: none;
	max-width: 100%;
	overflow-x: auto;
}

.thumbs {
	display: flex;
	gap: 10px;
	width: max-content;
}

.thumb {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 3px;
	color: #fff;
	font-size: 12px;
}

.frame {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 56px;
	height: 70px;
	overflow: hidden;
	border: solid 3px transparent;
	border-radius: 12px;
	background: linear-gradient(160deg, #3a2560, #1e1232);
	isolation: isolate;
}

.selected {
	border-color: #fff;
}

.thumbText {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 3;
	overflow: hidden;
	padding: 0 3px;
	font-size: 10px;
	font-weight: bold;
	text-align: center;
	overflow-wrap: anywhere;
}
</style>
