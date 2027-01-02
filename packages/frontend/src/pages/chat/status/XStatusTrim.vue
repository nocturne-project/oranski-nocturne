<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.header">
		<button class="_button" :class="$style.back" :aria-label="i18n.ts.goBack" @click="emit('back')"><i class="ti ti-chevron-left"></i></button>
		<h1 :class="$style.title">{{ i18n.ts._chatStatus.chooseSeconds }}</h1>
	</div>
	<div :class="$style.body">
		<video ref="video" :class="$style.preview" :src="src" autoplay muted playsinline @loadeddata="onLoaded" @timeupdate="loop" @ended="restart"></video>
		<div :class="$style.range">{{ fmt(start) }} 〜 {{ fmt(start + STATUS_VIDEO_SECONDS) }}</div>
		<div :class="$style.note">{{ i18n.ts._chatStatus.selectedLoops }}</div>
		<div :class="$style.strip">
			<div :class="$style.frames">
				<img v-for="(f, i) in frames" :key="i" :class="$style.frame" :src="f" alt="">
			</div>
			<input v-model.number="start" :class="$style.slider" type="range" min="0" :max="max" step="0.1" :aria-label="i18n.ts._chatStatus.chooseSeconds" :style="{ '--thumb': `${thumb}%` }" @input="restart">
		</div>
		<div :class="$style.ticks">
			<span v-for="i in 5" :key="i">{{ tick(duration * (i - 1) / 4) }}</span>
		</div>
		<button class="_button" :class="$style.use" @click="emit('done', start)">{{ i18n.ts._chatStatus.useTheseSeconds }}</button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { STATUS_VIDEO_SECONDS } from './status-media.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{ src: string; duration: number }>();
const emit = defineEmits<{
	(ev: 'done', start: number): void;
	(ev: 'back'): void;
}>();

const video = useTemplateRef('video');
const start = ref(0);
const frames = ref<string[]>([]);
const max = computed(() => Math.floor((props.duration - STATUS_VIDEO_SECONDS) * 10) / 10);
const thumb = computed(() => STATUS_VIDEO_SECONDS / props.duration * 100);
let disposed = false;

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const tick = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function restart() {
	if (video.value == null) return;
	video.value.currentTime = start.value;
	video.value.play().catch(() => {});
}

function loop() {
	const v = video.value;
	if (v && (v.currentTime >= start.value + STATUS_VIDEO_SECONDS || v.currentTime < start.value - 0.2)) restart();
}

function onLoaded() {
	video.value?.play().catch(() => {});
}

// コマの一覧は、別の video を順に送って作る
onMounted(async () => {
	const v = window.document.createElement('video');
	v.muted = true;
	v.playsInline = true;
	v.preload = 'auto';
	v.src = props.src;
	const once = (name: string) => new Promise<void>(resolve => {
		v.addEventListener(name, () => resolve(), { once: true });
		window.setTimeout(resolve, 3000);
	});
	v.load();
	await once('loadeddata');
	const canvas = window.document.createElement('canvas');
	canvas.width = 114;
	canvas.height = 128;
	for (let i = 0; i < 6 && !disposed; i++) {
		v.currentTime = Math.min(props.duration - 0.1, props.duration * (i + 0.5) / 6);
		await once('seeked');
		if (v.videoWidth === 0) break;
		const scale = Math.max(canvas.width / v.videoWidth, canvas.height / v.videoHeight);
		const w = v.videoWidth * scale;
		const h = v.videoHeight * scale;
		canvas.getContext('2d')!.drawImage(v, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
		frames.value.push(canvas.toDataURL('image/jpeg', 0.6));
	}
	v.removeAttribute('src');
	v.load();
});

onUnmounted(() => { disposed = true; });
</script>

<style lang="scss" module>
.root {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
}

.header {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: max(8px, env(safe-area-inset-top)) 8px 8px;
}

.back {
	width: 44px;
	height: 44px;
	text-align: center;
	font-size: 22px;
}

.title {
	margin: 0;
	font-size: 16px;
}

.body {
	flex: 1;
	min-height: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	overflow-y: auto;
	padding: 0 24px max(16px, env(safe-area-inset-bottom));
}

.preview {
	flex: 1;
	min-height: 180px;
	max-height: 420px;
	aspect-ratio: 3 / 5;
	max-width: 100%;
	border-radius: 24px;
	object-fit: cover;
	background: #000;
}

.range {
	font-size: 36px;
	font-weight: bold;
	font-variant-numeric: tabular-nums;
}

.note {
	font-size: 13px;
	opacity: 0.8;
}

.strip {
	position: relative;
	flex: none;
	width: min(100%, 342px);
	height: 64px;
}

.frames {
	display: flex;
	width: 100%;
	height: 100%;
	overflow: hidden;
	border-radius: 12px;
	background: var(--MI_THEME-panel);
}

.frame {
	flex: 1;
	min-width: 0;
	height: 100%;
	object-fit: cover;
}

.slider {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	margin: 0;
	appearance: none;
	-webkit-appearance: none;
	background: transparent;

	&::-webkit-slider-thumb {
		-webkit-appearance: none;
		box-sizing: border-box;
		width: max(44px, var(--thumb));
		height: 64px;
		border: solid 4px #d9b3ff;
		border-radius: 12px;
		background: transparent;
	}

	&::-moz-range-thumb {
		box-sizing: border-box;
		width: max(44px, var(--thumb));
		height: 64px;
		border: solid 4px #d9b3ff;
		border-radius: 12px;
		background: transparent;
	}
}

.ticks {
	display: flex;
	justify-content: space-between;
	width: min(100%, 342px);
	font-size: 11px;
	opacity: 0.7;
}

.use {
	flex: none;
	width: min(100%, 342px);
	min-height: 56px;
	border-radius: 999px;
	text-align: center;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 16px;
	font-weight: bold;
}
</style>
