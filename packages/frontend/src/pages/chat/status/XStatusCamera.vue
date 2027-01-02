<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<video ref="preview" :class="[$style.preview, { [$style.mirror]: facing === 'user' }]" autoplay muted playsinline></video>
	<div :class="$style.top">
		<button class="_button" :class="$style.round" :aria-label="i18n.ts.close" @click="emit('cancel')"><i class="ti ti-x"></i></button>
		<button class="_button" :class="$style.round" :aria-label="i18n.ts._chatStatus.switchCamera" :disabled="recording" @click="switchCamera"><i class="ti ti-camera-rotate"></i></button>
	</div>
	<div v-if="failed" :class="$style.failed">{{ i18n.ts._chatStatus.cameraUnavailable }}</div>
	<div :class="$style.panel">
		<div :class="$style.modes">
			<button class="_button" :class="[$style.mode, { [$style.active]: mode === 'photo' }]" :aria-pressed="mode === 'photo'" :disabled="recording" @click="mode = 'photo'">{{ i18n.ts._chatStatus.photo }}</button>
			<button class="_button" :class="[$style.mode, { [$style.active]: mode === 'video' }]" :aria-pressed="mode === 'video'" :disabled="recording" @click="mode = 'video'">{{ i18n.ts._chatStatus.video2s }}</button>
		</div>
		<button class="_button" :class="$style.shutter" :aria-label="i18n.ts._chatStatus.shoot" :disabled="!ready || recording" @click="shoot">
			<svg viewBox="0 0 92 92" width="92" height="92" aria-hidden="true">
				<circle cx="46" cy="46" r="42" fill="none" stroke="#fff" stroke-width="5"/>
				<circle cx="46" cy="46" r="42" fill="none" stroke="#c98cff" stroke-width="7" :class="[$style.arc, { [$style.running]: recording }]" transform="rotate(-90 46 46)"/>
				<circle cx="46" cy="46" r="34" fill="#ff6b81"/>
			</svg>
		</button>
		<div :class="$style.caption">{{ mode === 'video' ? i18n.ts._chatStatus.stopsIn2s : i18n.ts._chatStatus.pressToShoot }}</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import { STATUS_VIDEO_SECONDS } from './status-media.js';
import { i18n } from '@/i18n.js';

const emit = defineEmits<{
	(ev: 'shot', file: Blob, type: 'image' | 'video'): void;
	(ev: 'cancel'): void;
}>();

const preview = useTemplateRef('preview');
const mode = ref<'photo' | 'video'>('video');
const facing = ref<'user' | 'environment'>('environment');
const ready = ref(false);
const recording = ref(false);
const failed = ref(false);
let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let stopTimer: number | null = null;
let disposed = false;
// 切り替えを続けて押したときに、古い方の起動結果を捨てるための番号
let generation = 0;

function stopStream() {
	stream?.getTracks().forEach(t => t.stop());
	stream = null;
	ready.value = false;
}

async function start() {
	stopStream();
	const current = ++generation;
	const stale = () => disposed || current !== generation;
	failed.value = false;
	try {
		const opened = await window.navigator.mediaDevices.getUserMedia({
			video: { facingMode: facing.value, width: { ideal: 1280 }, height: { ideal: 1280 } },
			audio: false,
		});
		if (stale() || preview.value == null) {
			opened.getTracks().forEach(t => t.stop());
			return;
		}
		stream = opened;
		preview.value.srcObject = opened;
		await preview.value.play();
		if (!stale()) ready.value = true;
	} catch {
		if (!stale()) failed.value = true;
	}
}

function switchCamera() {
	facing.value = facing.value === 'user' ? 'environment' : 'user';
	start();
}

function shoot() {
	const video = preview.value;
	if (video == null || stream == null) return;
	if (mode.value === 'photo') {
		const canvas = window.document.createElement('canvas');
		canvas.width = video.videoWidth;
		canvas.height = video.videoHeight;
		canvas.getContext('2d')!.drawImage(video, 0, 0);
		canvas.toBlob(blob => { if (blob) emit('shot', blob, 'image'); }, 'image/jpeg', 0.9);
		return;
	}
	const mimeType = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
	const chunks: Blob[] = [];
	recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
	recorder.ondataavailable = ev => { if (ev.data.size > 0) chunks.push(ev.data); };
	recorder.onstop = () => {
		recording.value = false;
		if (!disposed) emit('shot', new Blob(chunks, { type: recorder!.mimeType }), 'video');
	};
	recorder.start();
	recording.value = true;
	stopTimer = window.setTimeout(() => recorder?.stop(), STATUS_VIDEO_SECONDS * 1000);
}

onMounted(start);
onUnmounted(() => {
	disposed = true;
	if (stopTimer != null) window.clearTimeout(stopTimer);
	if (recorder?.state === 'recording') recorder.stop();
	stopStream();
});
</script>

<style lang="scss" module>
.root {
	position: absolute;
	inset: 0;
	background: #000;
	color: #fff;
}

.preview {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.mirror {
	transform: scaleX(-1);
}

.top {
	position: absolute;
	top: max(12px, env(safe-area-inset-top));
	left: 16px;
	right: 16px;
	display: flex;
	justify-content: space-between;
}

.round {
	width: 48px;
	height: 48px;
	border-radius: 999px;
	text-align: center;
	background: rgba(12, 6, 24, 0.6);
	color: #fff;
	font-size: 22px;
}

.failed {
	position: absolute;
	top: 35%;
	left: 24px;
	right: 24px;
	text-align: center;
}

.panel {
	position: absolute;
	bottom: 0;
	left: 0;
	right: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	padding: 14px 16px max(18px, env(safe-area-inset-bottom));
	background: rgba(12, 6, 24, 0.72);
}

.modes {
	display: flex;
	gap: 4px;
}

.mode {
	width: 88px;
	height: 44px;
	border-radius: 999px;
	text-align: center;
	color: #fff;
	font-size: 14px;
	font-weight: bold;
}

.active {
	background: #fff;
	color: #1e1232;
}

.shutter {
	width: 92px;
	height: 92px;
	border-radius: 999px;

	&:disabled {
		opacity: 0.8;
	}
}

.arc {
	stroke-dasharray: 264;
	stroke-dashoffset: 264;
}

.running {
	stroke-dashoffset: 0;
	transition: stroke-dashoffset 2s linear;
}

.caption {
	font-size: 13px;
}
</style>
