<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" :style="{ zIndex, ...viewport }" role="dialog" aria-modal="true">
	<input ref="fileInput" type="file" :accept="ACCEPTED_TYPES" hidden @change="onFile">

	<div v-if="step === 'sheet'" :class="$style.backdrop" @click.self="emit('closed')">
		<form :class="$style.sheet" @submit.prevent="postText">
			<div :class="$style.sheetHeader">
				<div :class="$style.title">{{ i18n.ts._chatStatus.add }}</div>
				<button class="_button" type="button" :class="$style.iconButton" :aria-label="i18n.ts.close" @click="emit('closed')"><i class="ti ti-x"></i></button>
			</div>
			<label :class="$style.label" for="chat-status-text">{{ i18n.ts._chatStatus.status }}</label>
			<input id="chat-status-text" ref="textInput" v-model="text" :class="$style.input" type="text" maxlength="30" autocomplete="off" enterkeyhint="done">
			<div v-if="needText" :class="$style.warn" role="alert">{{ i18n.ts._chatStatus.enterStatusFirst }}</div>
			<!-- 文字だけで投稿できると分かるように、入力欄のすぐ下にいつも出す -->
			<button class="_button" type="submit" :class="$style.primary" :disabled="text.trim() === '' || busy || reading" data-status-post>{{ i18n.ts._chatStatus.post }}</button>
			<div v-if="current.length > 0" :class="$style.currentList">
				<span :class="$style.label">{{ i18n.ts._chatStatus.current }}</span>
				<div :class="$style.currentRow">
					<span v-for="e in current" :key="e.id" :class="$style.currentItem">
						<XStatusBubble :entry="e"/>
						<span>{{ shortTime(postedAt(e)) }}</span>
					</span>
				</div>
			</div>
			<button class="_button" type="button" :class="$style.secondary" :disabled="reading" @click="openCamera"><i class="ti ti-camera"></i> {{ i18n.ts._chatStatus.shootPhotoOrVideo }}</button>
			<button class="_button" type="button" :class="$style.secondary" :disabled="reading" @click="openLibrary"><i class="ti ti-photo"></i> {{ i18n.ts._chatStatus.chooseRecent }}</button>
			<div :class="$style.footer">
				<span>{{ i18n.ts._chatStatus.mediaOptional }}</span>
				<b>{{ i18n.ts._chatStatus.disappearsIn24h }}</b>
			</div>
		</form>
	</div>

	<XStatusCamera v-else-if="step === 'camera'" @shot="onShot" @cancel="step = 'sheet'"/>

	<XStatusTrim v-else-if="step === 'trim' && picked" :src="picked.url" :duration="duration" @done="onTrimmed" @back="reset"/>

	<div v-else-if="step === 'confirm' && picked" :class="$style.full">
		<video v-if="picked.type === 'video'" :class="$style.media" :src="picked.url" autoplay muted playsinline @timeupdate="loopSelection" @ended="restartSelection"></video>
		<img v-else :class="$style.media" :src="picked.url" alt="">
		<div :class="$style.confirmTop">
			<button class="_button" :class="$style.iconButton" :aria-label="i18n.ts._chatStatus.retake" :disabled="busy" @click="retake"><i class="ti ti-chevron-left"></i></button>
			<h1 :class="$style.confirmTitle">{{ i18n.ts._chatStatus.confirmTitle }}</h1>
		</div>
		<div :class="$style.bigText">{{ text.trim() }}</div>
		<div :class="$style.confirmPanel">
			<div :class="$style.previewRow">
				<div :class="$style.mini">
					<video v-if="picked.type === 'video'" :class="$style.miniMedia" :src="picked.url" autoplay muted playsinline @timeupdate="loopSelection" @ended="restartSelection"></video>
					<img v-else :class="$style.miniMedia" :src="picked.url" alt="">
					<span :class="$style.miniText"><span>{{ text.trim() }}</span></span>
				</div>
				<div>
					<div :class="$style.sub">{{ i18n.ts._chatStatus.looksLikeThis }}</div>
					<div :class="$style.sub">{{ i18n.ts._chatStatus.disappearsAt }}</div>
					<div :class="$style.expires">{{ expiresLabel }}</div>
				</div>
			</div>
			<div :class="$style.actions">
				<button class="_button" :class="$style.retake" :disabled="busy" @click="retake">{{ i18n.ts._chatStatus.retake }}</button>
				<button class="_button" :class="$style.submit" :disabled="busy" @click="postMedia">{{ busy ? i18n.ts._chatStatus.posting : i18n.ts._chatStatus.post }}</button>
			</div>
		</div>
	</div>

	<div v-else-if="step === 'rejected' && picked" :class="$style.page">
		<div :class="$style.pageHeader">
			<button class="_button" :class="$style.iconButton" :aria-label="i18n.ts.goBack" @click="reset"><i class="ti ti-chevron-left"></i></button>
			<div :class="$style.confirmTitle">{{ i18n.ts._chatStatus.selectedPhoto }}</div>
		</div>
		<div :class="$style.rejected">
			<div :class="$style.thumb">
				<video v-if="picked.type === 'video'" :class="$style.miniMedia" :src="picked.url" muted playsinline preload="metadata"></video>
				<img v-else :class="$style.miniMedia" :src="picked.url" alt="">
				<i class="ti ti-ban" :class="$style.ban"></i>
			</div>
			<h2 :class="$style.rejectedTitle">{{ i18n.ts._chatStatus.cannotUse }}</h2>
			<template v-if="takenAt">
				<div>{{ i18n.ts._chatStatus.sinceShot }}</div>
				<div :class="$style.elapsed">{{ elapsed }}</div>
				<div>{{ i18n.ts._chatStatus.within10min }}</div>
				<svg :class="$style.timeline" viewBox="0 0 346 86" role="img" :aria-label="i18n.tsx._chatStatus.timelineAria({ taken: dateTime(takenAt), from: time(windowFrom), to: time(now) })">
					<line x1="12" y1="40" x2="334" y2="40" stroke="currentColor" stroke-opacity="0.3" stroke-width="4" stroke-linecap="round"/>
					<line x1="224" y1="40" x2="334" y2="40" stroke="#58d4c9" stroke-width="10" stroke-linecap="round"/>
					<circle cx="16" cy="40" r="9" fill="#ff8f9f"/>
					<text x="279" y="20" text-anchor="middle" :class="$style.usable">{{ i18n.ts._chatStatus.usableTime }}</text>
					<text x="2" y="64">{{ i18n.ts._chatStatus.shotTime }}</text>
					<text x="2" y="80">{{ time(takenAt) }}</text>
					<text x="224" y="64" text-anchor="middle">{{ time(windowFrom) }}</text>
					<text x="344" y="64" text-anchor="end">{{ i18n.tsx._chatStatus.nowAt({ time: time(now) }) }}</text>
				</svg>
			</template>
			<div v-else>{{ i18n.ts._chatStatus.within10min }}</div>
			<button class="_button" :class="$style.primary" :disabled="reading" @click="openCamera"><i class="ti ti-camera"></i> {{ i18n.ts._chatStatus.shootNow }}</button>
			<button class="_button" :class="$style.secondary" :disabled="reading" @click="openLibrary">{{ i18n.ts._chatStatus.chooseAnother }}</button>
			<div :class="$style.sub">{{ i18n.ts._chatStatus.unknownDateRejected }}</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import XStatusBubble from './XStatusBubble.vue';
import XStatusCamera from './XStatusCamera.vue';
import XStatusTrim from './XStatusTrim.vue';
import { useVisibleViewport } from './viewport.js';
import { ACCEPTED_TYPES, LIBRARY_MAX_AGE_MS, STATUS_LIFETIME_MS, STATUS_VIDEO_SECONDS, postStatusMedia, postedAt, readCaptureDate, shortTime } from './status-media.js';
import type { StatusEntry, StatusSource } from './status-media.js';
import { chatDateTime, chatTime } from '../chat-util.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';

defineProps<{
	/** いま出ている自分の一言(古い順) */
	current: StatusEntry[];
}>();

const emit = defineEmits<{
	(ev: 'posted'): void;
	(ev: 'closed'): void;
}>();

type Picked = { file: Blob; type: 'image' | 'video'; url: string; source: StatusSource };

const zIndex = os.claimZIndex('middle');
const viewport = useVisibleViewport();
const fileInput = useTemplateRef('fileInput');
const textInput = useTemplateRef('textInput');
const step = ref<'sheet' | 'camera' | 'trim' | 'confirm' | 'rejected'>('sheet');
const text = ref('');
const picked = ref<Picked | null>(null);
const takenAt = ref<Date | null>(null);
const duration = ref(0);
const start = ref(0);
const now = ref(new Date());
const busy = ref(false);
const needText = ref(false);
// 選んだファイルを読んでいる間は、ほかの操作を止める
const reading = ref(false);
let disposed = false;

const windowFrom = computed(() => new Date(now.value.getTime() - LIBRARY_MAX_AGE_MS));
const elapsed = computed(() => {
	const minutes = Math.floor((now.value.getTime() - (takenAt.value?.getTime() ?? 0)) / 60000);
	if (minutes < 60) return i18n.tsx._chatStatus.minutes({ n: minutes });
	if (minutes < 60 * 48) return i18n.tsx._chatStatus.hours({ n: Math.floor(minutes / 60) });
	return i18n.tsx._chatStatus.days({ n: Math.floor(minutes / 1440) });
});
const expiresLabel = computed(() => chatDateTime(new Date(now.value.getTime() + STATUS_LIFETIME_MS).toISOString()));
const time = (d: Date) => chatTime(d.toISOString());
const dateTime = (d: Date) => chatDateTime(d.toISOString());

function release() {
	if (picked.value) URL.revokeObjectURL(picked.value.url);
	picked.value = null;
}

function reset() {
	release();
	step.value = 'sheet';
}

/** 写真・動画は一言と一緒に投稿するので、先に一言を入れてもらう */
function requireText(): boolean {
	needText.value = text.value.trim() === '';
	if (needText.value) {
		step.value = 'sheet';
		nextTick(() => textInput.value?.focus());
	}
	return !needText.value;
}

function openCamera() {
	if (!requireText()) return;
	release();
	step.value = 'camera';
}

function openLibrary() {
	if (!requireText() || fileInput.value == null) return;
	fileInput.value.value = '';
	fileInput.value.click();
}

function videoDuration(url: string): Promise<number> {
	return new Promise(resolve => {
		const v = window.document.createElement('video');
		v.preload = 'metadata';
		v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
		v.onerror = () => resolve(0);
		window.setTimeout(() => resolve(0), 5000);
		v.src = url;
		v.load();
	});
}

async function onFile() {
	const file = fileInput.value?.files?.[0];
	if (file == null) return;
	const type = file.type.startsWith('video/') ? 'video' : 'image';
	reading.value = true;
	try {
		await readPicked(file, type);
	} finally {
		reading.value = false;
	}
}

async function readPicked(file: File, type: 'image' | 'video') {
	const taken = await readCaptureDate(file);
	if (disposed) return;
	release();
	picked.value = { file, type, url: URL.createObjectURL(file), source: 'library' };
	takenAt.value = taken;
	now.value = new Date();
	start.value = 0;
	if (taken == null || now.value.getTime() - taken.getTime() > LIBRARY_MAX_AGE_MS) {
		step.value = 'rejected';
		return;
	}
	if (type === 'video') {
		duration.value = await videoDuration(picked.value.url);
		if (disposed) return;
		if (duration.value > STATUS_VIDEO_SECONDS + 0.1) {
			step.value = 'trim';
			return;
		}
	}
	step.value = 'confirm';
}

function onShot(file: Blob, type: 'image' | 'video') {
	release();
	picked.value = { file, type, url: URL.createObjectURL(file), source: 'camera' };
	start.value = 0;
	now.value = new Date();
	step.value = 'confirm';
}

function onTrimmed(value: number) {
	start.value = value;
	now.value = new Date();
	step.value = 'confirm';
}

// 大きい表示も小さい見本も、投稿する区間だけをくり返す
function restartSelection(ev: Event) {
	const v = ev.target as HTMLVideoElement;
	v.currentTime = start.value;
	v.play().catch(() => {});
}

function loopSelection(ev: Event) {
	const v = ev.target as HTMLVideoElement;
	if (v.currentTime >= start.value + STATUS_VIDEO_SECONDS || v.currentTime < start.value - 0.2) restartSelection(ev);
}

function retake() {
	if (picked.value?.source === 'camera') openCamera();
	else openLibrary();
}

async function postText() {
	if (busy.value || text.value.trim() === '') return;
	busy.value = true;
	try {
		await os.apiWithDialog('chat/profile/update' as any, { status: text.value.trim() } as any);
		emit('posted');
		emit('closed');
	} finally {
		busy.value = false;
	}
}

async function postMedia() {
	if (busy.value || picked.value == null) return;
	busy.value = true;
	try {
		await postStatusMedia({ status: text.value.trim(), file: picked.value.file, source: picked.value.source, start: start.value });
		emit('posted');
		emit('closed');
	} catch (err: any) {
		if (err.code === 'CAPTURE_TOO_OLD' || err.code === 'CAPTURE_DATE_UNKNOWN') {
			if (err.code === 'CAPTURE_DATE_UNKNOWN') takenAt.value = null;
			now.value = new Date();
			step.value = 'rejected';
		} else if (!err.handledByTermsConsent) {
			os.alert({
				type: 'error',
				text: err.code === 'FILE_TOO_LARGE' ? i18n.ts._chatStatus.tooLarge
					: err.code === 'UNSUPPORTED_FILE' ? i18n.ts._chatStatus.unsupported
					: i18n.ts._chatStatus.failed,
			});
		}
	} finally {
		busy.value = false;
	}
}

const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !busy.value) emit('closed'); };
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => {
	disposed = true;
	window.removeEventListener('keydown', onKey);
	release();
});
</script>

<style lang="scss" module>
.currentList {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
}

.currentRow {
	display: flex;
	gap: 10px;
	overflow-x: auto;
}

.currentItem {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	gap: 3px;
	font-size: 12px;
}

.root {
	position: fixed;
	left: 0;
	right: 0;
	touch-action: manipulation;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.backdrop {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	justify-content: flex-end;
	align-items: center;
	background: rgba(10, 4, 20, 0.6);
}

.sheet {
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	gap: 10px;
	width: 100%;
	max-width: 500px;
	max-height: 100%;
	overflow-y: auto;
	padding: 12px 20px max(16px, env(safe-area-inset-bottom));
	border-radius: 24px 24px 0 0;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);

	&:focus-within {
		padding-bottom: 16px;
	}
}

.sheetHeader {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.title {
	font-size: 17px;
	font-weight: bold;
}

.iconButton {
	flex: none;
	width: 44px;
	height: 44px;
	text-align: center;
	font-size: 20px;
}

.label {
	font-size: 12px;
	opacity: 0.8;
}

.input {
	flex: none;
	box-sizing: border-box;
	width: 100%;
	height: 48px;
	padding: 0 14px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 12px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	font-size: 16px;
	-webkit-user-select: text;
	user-select: text;
}

.warn {
	color: var(--MI_THEME-error);
	font-size: 13px;
}

.primary,
.secondary {
	flex: none;
	width: 100%;
	min-height: 56px;
	border-radius: 999px;
	text-align: center;
	font-weight: bold;
}

.primary {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 16px;

	&:disabled {
		opacity: 0.4;
	}
}

.secondary {
	border: solid 1.5px var(--MI_THEME-accent);
	font-size: 14px;
}

.footer {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	gap: 8px;
	font-size: 12px;
}

.full {
	position: absolute;
	inset: 0;
	background: #000;
	color: #fff;
}

.media {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.confirmTop {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	display: flex;
	align-items: center;
	gap: 4px;
	padding: max(10px, env(safe-area-inset-top)) 10px 10px;
	background: rgba(12, 6, 24, 0.6);
	color: #fff;

	> button {
		color: #fff;
	}
}

.confirmTitle {
	margin: 0;
	font-size: 16px;
	font-weight: bold;
}

.bigText {
	position: absolute;
	top: 42%;
	left: 16px;
	right: 16px;
	transform: translateY(-50%);
	text-align: center;
	overflow-wrap: anywhere;
	font-size: 30px;
	font-weight: bold;
	line-height: 1.4;
}

.confirmPanel {
	position: absolute;
	bottom: 0;
	left: 0;
	right: 0;
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 16px 20px max(18px, env(safe-area-inset-bottom));
	background: rgba(20, 10, 38, 0.92);
}

.previewRow {
	display: flex;
	align-items: center;
	gap: 14px;
}

// 一覧の吹き出し(XStatusBubble)と同じ大きさで見せる
.mini {
	position: relative;
	flex: none;
	width: 76px;
	height: 36px;
	overflow: hidden;
	border-radius: 14px;
	isolation: isolate;
	transform: translateZ(0);
}

.miniMedia {
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.miniText {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	justify-content: center;
	padding: 0 7px;
	text-align: center;
	background: rgba(12, 6, 24, 0.3);
	color: #fff;
	font-size: 10px;
	line-height: 14px;

	> span {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
}

.sub {
	font-size: 12px;
	opacity: 0.85;
}

.expires {
	font-size: 19px;
	font-weight: bold;
}

.actions {
	display: flex;
	gap: 10px;
}

.retake,
.submit {
	min-height: 56px;
	border-radius: 999px;
	text-align: center;
	font-size: 16px;
	font-weight: bold;
}

.retake {
	flex: 1;
	border: solid 1.5px #d9b3ff;
	color: #fff;
}

.submit {
	flex: 1.4;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.page {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
}

.pageHeader {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: max(8px, env(safe-area-inset-top)) 8px 8px;
}

.rejected {
	flex: 1;
	min-height: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	overflow-y: auto;
	padding: 0 22px max(16px, env(safe-area-inset-bottom));
	text-align: center;
}

.thumb {
	position: relative;
	flex: none;
	width: 150px;
	height: 190px;
	overflow: hidden;
	border-radius: 16px;

	&::after {
		content: '';
		position: absolute;
		inset: 0;
		background: rgba(12, 6, 24, 0.55);
	}
}

.ban {
	position: absolute;
	z-index: 1;
	top: 50%;
	left: 50%;
	transform: translate(-50%, -50%);
	color: #ff8f9f;
	font-size: 80px;
}

.rejectedTitle {
	margin: 4px 0;
	font-size: 22px;
}

.elapsed {
	color: #ff8f9f;
	font-size: 52px;
	font-weight: bold;
	line-height: 1.1;
}

.timeline {
	flex: none;
	width: min(100%, 346px);
	fill: currentColor;
	font-size: 11px;
}

.usable {
	fill: #58d4c9;
	font-weight: bold;
}
</style>
