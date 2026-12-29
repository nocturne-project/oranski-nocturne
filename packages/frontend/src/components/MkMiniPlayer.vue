<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-show="track != null"
	ref="rootEl"
	:class="[$style.root, miniPlayer.compact ? $style.compact : $style[`size_${size}`]]"
	:style="{ left: `${position.left}px`, top: `${position.top}px` }"
	data-mini-player
	:data-compact="miniPlayer.compact"
	:data-size="size"
	@pointerdown="onPointerdown"
	@click.capture="onClickCapture"
	@contextmenu.prevent.stop
>
	<div v-if="!miniPlayer.compact" :class="$style.header">
		<button class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.shrink" :aria-label="i18n.ts._miniPlayer.shrink" @click="miniPlayer.compact = true"><i class="ti ti-arrows-minimize"></i></button>
		<button class="_button" :class="[$style.button, $style.sizeButton]" :title="sizeText" :aria-label="sizeText" data-mini-size @click="cycleSize"><i class="ti ti-resize" aria-hidden="true"></i></button>
		<div :class="$style.source">
			<MkA v-if="track?.playlist" :class="$style.playlist" :to="`/playlists/${track.playlist.id}`" data-mini-playlist>
				<span :class="$style.playlistName"><i class="ti ti-playlist"></i><span :class="$style.ellipsis">{{ track.playlist.name }}</span></span>
				<span :class="$style.position">{{ i18n.ts._playlist.title }}・{{ miniPlayer.index + 1 }} / {{ miniPlayer.queue.length }}</span>
			</MkA>
			<span v-else :class="$style.handle"></span>
		</div>
		<span :class="$style.balance"></span>
		<button class="_button" :class="$style.button" :title="i18n.ts.close" :aria-label="i18n.ts.close" data-mini-close @click="closeMiniPlayer"><i class="ti ti-x"></i></button>
	</div>

	<!-- video 要素は音声にも使う。小さい表示でも DOM に残し、見えなくするだけにする -->
	<div :class="[$style.stage, { [$style.stageHidden]: miniPlayer.compact, [$style.stageAudio]: coverArt }]" @click="onStageClick">
		<video
			ref="videoEl"
			:class="$style.video"
			playsinline
			webkit-playsinline
			preload="metadata"
			@play="miniPlayer.playing = true"
			@pause="miniPlayer.playing = false"
			@timeupdate="onTimeupdate"
			@durationchange="onDurationchange"
			@ended="onEnded"
			@error="onError"
		></video>
		<i v-if="coverArt" class="ti ti-music" :class="$style.audioIcon"></i>
		<button v-if="isVideo && !miniPlayer.compact && track != null && !needsReveal(track)" class="_button" :class="$style.fullscreen" :title="i18n.ts._miniPlayer.fullscreen" :aria-label="i18n.ts._miniPlayer.fullscreen" data-mini-fullscreen @click.stop="enterFullscreen"><i class="ti ti-maximize" aria-hidden="true"></i></button>
		<button v-if="track != null && needsReveal(track)" class="_button" :class="$style.cover" data-mini-cover @click.stop="reveal">
			<span><i class="ti ti-eye-exclamation"></i> {{ track.file.isSensitive ? i18n.ts.sensitive : i18n.ts.video }}</span>
			<span>{{ i18n.ts.clickToShow }}</span>
		</button>
	</div>

	<div v-if="!miniPlayer.compact" :class="$style.meta">
		<MkA v-if="track?.noteId" :class="[$style.titleText, $style.ellipsis]" :to="`/notes/${track.noteId}`">{{ title }}</MkA>
		<span v-else :class="[$style.titleText, $style.ellipsis]">{{ title }}</span>
		<span v-if="track?.subtitle" :class="[$style.subtitle, $style.ellipsis]">{{ track.subtitle }}</span>
	</div>

	<div v-if="!miniPlayer.compact" :class="$style.body">
		<div v-if="miniPlayer.failed" :class="$style.failed">{{ i18n.ts._miniPlayer.failed }}</div>
		<input
			:class="$style.seek"
			type="range"
			min="0"
			:max="miniPlayer.duration || 0"
			step="0.1"
			:value="miniPlayer.time"
			:aria-label="i18n.ts._miniPlayer.seek"
			@input="seek(Number(($event.target as HTMLInputElement).value))"
		/>
		<div :class="$style.times" data-mini-time><span>{{ format(miniPlayer.time) }}</span><span>{{ format(miniPlayer.duration) }}</span></div>
		<div :class="$style.controls">
			<button v-if="miniPlayer.queue.length > 1" class="_button" :class="[$style.button, { [$style.on]: miniPlayer.shuffle }]" :title="i18n.ts._miniPlayer.shuffle" :aria-label="i18n.ts._miniPlayer.shuffle" :aria-pressed="miniPlayer.shuffle" data-mini-shuffle @click="setShuffle(!miniPlayer.shuffle)"><i class="ti ti-arrows-shuffle"></i></button>
			<button v-if="miniPlayer.queue.length > 1" class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.previous" :aria-label="i18n.ts._miniPlayer.previous" data-mini-prev @click="prev"><i class="ti ti-player-skip-back"></i></button>
			<button v-else class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.back10" :aria-label="i18n.ts._miniPlayer.back10" @click="seek(miniPlayer.time - 10)"><i class="ti ti-rotate"></i><span :class="$style.seekLabel">10</span></button>
			<button class="_button" :class="[$style.button, $style.playButton]" :title="playLabel" :aria-label="playLabel" data-mini-play @click="togglePlay"><i class="ti" :class="miniPlayer.playing ? 'ti-player-pause' : 'ti-player-play'"></i></button>
			<button v-if="miniPlayer.queue.length > 1" class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.next" :aria-label="i18n.ts._miniPlayer.next" data-mini-next @click="next"><i class="ti ti-player-skip-forward"></i></button>
			<button v-else class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.forward10" :aria-label="i18n.ts._miniPlayer.forward10" @click="seek(miniPlayer.time + 10)"><i class="ti ti-rotate-clockwise"></i><span :class="$style.seekLabel">10</span></button>
			<button class="_button" :class="[$style.button, { [$style.on]: miniPlayer.loop !== 'off' }]" :title="loopLabel" :aria-label="loopLabel" data-mini-loop @click="cycleLoop"><i class="ti" :class="miniPlayer.loop === 'one' ? 'ti-repeat-once' : 'ti-repeat'"></i></button>
		</div>
	</div>

	<div v-else :class="$style.pill">
		<button class="_button" :class="[$style.button, $style.playButton]" :title="playLabel" :aria-label="playLabel" data-mini-play @click="togglePlay"><i class="ti" :class="miniPlayer.playing ? 'ti-player-pause' : 'ti-player-play'"></i></button>
		<div :class="$style.time" data-mini-time>{{ format(miniPlayer.time) }} / {{ format(miniPlayer.duration) }}</div>
		<button class="_button" :class="$style.button" :title="i18n.ts._miniPlayer.expand" :aria-label="i18n.ts._miniPlayer.expand" data-mini-expand @click="miniPlayer.compact = false"><i class="ti ti-arrows-maximize"></i></button>
		<button class="_button" :class="[$style.button, $style.closeApart]" :title="i18n.ts.close" :aria-label="i18n.ts.close" data-mini-close @click="closeMiniPlayer"><i class="ti ti-x"></i></button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue';
import { i18n } from '@/i18n.js';
import { miLocalStorage } from '@/local-storage.js';
import { canRevealFile } from '@/utility/sensitive-file.js';
import { closeMiniPlayer, currentTrack, cycleLoop, displayFileName, isVideoTrack, miniPlayer, needsReveal, next, onEnded, onError, prev, registerMiniPlayerElement, seek, setShuffle, togglePlay } from '@/utility/mini-player.js';

const MARGIN = 8;

const rootEl = useTemplateRef('rootEl');
const videoEl = useTemplateRef('videoEl');

const track = computed(() => currentTrack());
const isVideo = computed(() => track.value != null && isVideoTrack(track.value));
const title = computed(() => displayFileName(track.value?.title ?? track.value?.file.name ?? ''));
// 音声はジャケット風の面にする。閲覧の確認が要る間は黒い面のまま
const coverArt = computed(() => track.value != null && !isVideo.value && !needsReveal(track.value));
const playLabel = computed(() => miniPlayer.playing ? i18n.ts._miniPlayer.pause : i18n.ts._miniPlayer.play);
const loopLabel = computed(() => ({ off: i18n.ts._miniPlayer.loopOff, all: i18n.ts._miniPlayer.loopAll, one: i18n.ts._miniPlayer.loopOne })[miniPlayer.loop]);

// 置き場所は「動ける範囲の中の割合」で覚える(向きや大きさが変わっても画面の中に残る)
const saved = miLocalStorage.getItemAsJson('miniPlayer') as { x?: number; y?: number; compact?: boolean; size?: string } | undefined;
const ratio = { x: clamp01(saved?.x ?? 1), y: clamp01(saved?.y ?? 1) };
miniPlayer.compact = saved?.compact ?? false;

// 大きい表示の大きさ(端末に保存)
const SIZES = ['small', 'medium', 'large'] as const;
const size = ref<typeof SIZES[number]>(SIZES.find(x => x === saved?.size) ?? 'large');
const sizeName = computed(() => ({ small: i18n.ts.small, medium: i18n.ts.medium, large: i18n.ts.large })[size.value]);
const sizeText = computed(() => i18n.tsx._miniPlayer.size({ size: sizeName.value }));

function cycleSize(): void {
	size.value = SIZES[(SIZES.indexOf(size.value) + 1) % SIZES.length];
	save();
	nextTick(place);
}

const position = reactive({ left: -9999, top: -9999 });

function clamp01(v: number): number {
	return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

// 安全領域(env)は CSS からしか読めないので、見えない要素の余白にして測る
const probe = window.document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';

// 見えている範囲から、安全領域・下のツールバー・キーボードを除いた中で動かす
function bounds() {
	const viewport = window.visualViewport;
	const safe = getComputedStyle(probe);
	const top = (viewport?.offsetTop ?? 0) + parseFloat(safe.paddingTop) + MARGIN;
	const left = (viewport?.offsetLeft ?? 0) + parseFloat(safe.paddingLeft) + MARGIN;
	const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - parseFloat(safe.paddingRight) - MARGIN;
	let bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
	const footer = window.document.querySelector<HTMLElement>('[data-mobile-footer]');
	const footerRect = footer?.getBoundingClientRect();
	if (footerRect != null && footerRect.height > 0 && footerRect.top < bottom) bottom = footerRect.top;
	else bottom -= parseFloat(safe.paddingBottom);
	bottom -= MARGIN;
	const width = rootEl.value?.offsetWidth ?? 0;
	const height = rootEl.value?.offsetHeight ?? 0;
	return { minX: left, maxX: Math.max(left, right - width), minY: top, maxY: Math.max(top, bottom - height) };
}

let drag: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null;
let suppressClick = false;

function place(): void {
	if (track.value == null || drag?.moved) return;
	const b = bounds();
	position.left = Math.round(b.minX + (b.maxX - b.minX) * ratio.x);
	position.top = Math.round(b.minY + (b.maxY - b.minY) * ratio.y);
}

function save(): void {
	miLocalStorage.setItemAsJson('miniPlayer', { x: ratio.x, y: ratio.y, compact: miniPlayer.compact, size: size.value });
}

function onPointerdown(ev: PointerEvent): void {
	suppressClick = false;
	if (!ev.isPrimary || ev.button !== 0) return;
	if ((ev.target as HTMLElement).closest('button:not([data-mini-cover]), input, a')) return;
	// 速く動かすと指やマウスが枠の外へ出るので、動きと離す操作は window で受ける
	if (ev.pointerType === 'mouse') ev.preventDefault();
	drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, left: position.left, top: position.top, moved: false };
	window.addEventListener('pointermove', onPointermove);
	window.addEventListener('pointerup', onPointerup);
	window.addEventListener('pointercancel', onPointerup);
}

function stopDrag(): void {
	window.removeEventListener('pointermove', onPointermove);
	window.removeEventListener('pointerup', onPointerup);
	window.removeEventListener('pointercancel', onPointerup);
}

function onPointermove(ev: PointerEvent): void {
	if (drag == null || drag.id !== ev.pointerId) return;
	const dx = ev.clientX - drag.x;
	const dy = ev.clientY - drag.y;
	if (!drag.moved) {
		if (Math.hypot(dx, dy) < 6) return;
		drag.moved = true;
		rootEl.value?.setPointerCapture(ev.pointerId);
	}
	const b = bounds();
	position.left = Math.min(b.maxX, Math.max(b.minX, drag.left + dx));
	position.top = Math.min(b.maxY, Math.max(b.minY, drag.top + dy));
}

function onPointerup(ev: PointerEvent): void {
	if (drag == null || drag.id !== ev.pointerId) return;
	if (drag.moved) {
		const b = bounds();
		ratio.x = b.maxX > b.minX ? clamp01((position.left - b.minX) / (b.maxX - b.minX)) : 1;
		ratio.y = b.maxY > b.minY ? clamp01((position.top - b.minY) / (b.maxY - b.minY)) : 1;
		suppressClick = true;
		save();
	}
	drag = null;
	stopDrag();
}

// 動かした直後の click は、再生の切り替えなどに使わない
function onClickCapture(ev: MouseEvent): void {
	if (suppressClick) {
		suppressClick = false;
		ev.preventDefault();
		ev.stopPropagation();
	}
}

// 全画面の間だけブラウザの操作部を出す(iPhone は webkitEnterFullscreen が自前の操作部を持つ)
function enterFullscreen(): void {
	const video = videoEl.value as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
	if (video == null) return;
	if (typeof video.requestFullscreen === 'function') video.requestFullscreen().catch(() => {});
	else video.webkitEnterFullscreen?.();
}

function onFullscreenChange(): void {
	if (videoEl.value) videoEl.value.controls = window.document.fullscreenElement === videoEl.value;
}

// 全画面の間の操作はブラウザに任せる(二重に切り替わらないようにする)
function onStageClick(): void {
	if (window.document.fullscreenElement === videoEl.value && videoEl.value != null) return;
	togglePlay();
}

async function reveal(): Promise<void> {
	const target = track.value;
	if (target == null || !(await canRevealFile(target.file))) return;
	target.revealed = true;
}

function onTimeupdate(): void {
	miniPlayer.time = videoEl.value?.currentTime ?? 0;
}

function onDurationchange(): void {
	const duration = videoEl.value?.duration ?? 0;
	miniPlayer.duration = Number.isFinite(duration) ? duration : 0;
}

function format(seconds: number): string {
	const s = Math.floor(seconds);
	const h = Math.floor(s / 3600);
	const mm = Math.floor(s % 3600 / 60);
	const ss = String(s % 60).padStart(2, '0');
	return h > 0 ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

let timer: number | null = null;
let resizeObserver: ResizeObserver | null = null;

watch(() => miniPlayer.compact, () => {
	save();
	nextTick(place);
});

// 下のツールバーやキーボードは通知の無い形で出入りするので、表示している間は測り直す
watch(() => track.value != null, (showing) => {
	if (timer != null) window.clearInterval(timer);
	timer = showing ? window.setInterval(place, 300) : null;
	if (showing) nextTick(place);
});

onMounted(() => {
	registerMiniPlayerElement(videoEl.value);
	window.document.addEventListener('fullscreenchange', onFullscreenChange);
	window.document.body.appendChild(probe);
	window.addEventListener('resize', place);
	window.visualViewport?.addEventListener('resize', place);
	window.visualViewport?.addEventListener('scroll', place);
	resizeObserver = new ResizeObserver(place);
	resizeObserver.observe(rootEl.value!);
});

onBeforeUnmount(() => {
	registerMiniPlayerElement(null);
	window.document.removeEventListener('fullscreenchange', onFullscreenChange);
	probe.remove();
	stopDrag();
	if (timer != null) window.clearInterval(timer);
	window.removeEventListener('resize', place);
	window.visualViewport?.removeEventListener('resize', place);
	window.visualViewport?.removeEventListener('scroll', place);
	resizeObserver?.disconnect();
});
</script>

<style lang="scss" module>
.root {
	position: fixed;
	// ページより上、モーダルやメニュー(1000000〜)より下
	z-index: 900000;
	// 大きさごとの幅。画面の幅と、横向きで映像が縦にはみ出さない幅で抑える
	width: min(var(--playerWidth, 360px), calc(100vw - 16px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)), max(280px, calc((100dvh - 290px) * 16 / 9)));
	border-radius: 14px;
	overflow: clip;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	border: solid 1px var(--MI_THEME-divider);
	box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
	cursor: move;
}

.size_small {
	--playerWidth: 270px;

	.balance {
		display: none;
	}
}

.size_medium {
	--playerWidth: 344px;
}

.size_large {
	--playerWidth: 100vw;
}

// 中と大は、操作と文字も大きくする
.size_large {
	.titleText {
		font-size: 19px;
	}

	.controls .button {
		width: 52px;
		height: 52px;
		font-size: 22px;
	}

	.controls .playButton {
		width: 64px;
		height: 64px;
		font-size: 30px;
	}
}

@media (max-width: 699px) {
	// スマホは幅に余りが無いので、大は映像の面を縦にも広げる
	.size_large .stage:not(.stageHidden) {
		aspect-ratio: 1;
		height: auto;
		max-height: max(150px, calc(100dvh - 380px));
	}
}

@media (min-width: 700px) {
	.size_small {
		--playerWidth: 320px;
	}

	.size_medium {
		--playerWidth: 480px;
	}

	.size_large {
		--playerWidth: 720px;
	}

	.size_large .stageAudio {
		height: min(260px, 30vh);
	}
}

.fullscreen {
	position: absolute;
	right: 4px;
	bottom: 4px;
	display: grid;
	place-items: center;
	width: 44px;
	height: 44px;
	border-radius: 8px;
	font-size: 20px;
	color: #fff;
	background: rgb(0 0 0 / 0.45);
}

// 見出しを中央に保つための、右側の空き
.balance {
	flex: none;
	width: 44px;
}

.compact {
	width: auto;
	border-radius: 999px;
}

.header {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 2px 4px;
}

.source {
	flex: 1;
	min-width: 0;
	display: flex;
	justify-content: center;
}

.playlist {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	min-width: 0;
	min-height: 44px;
	line-height: 1.35;
}

.playlistName {
	display: flex;
	align-items: center;
	gap: 6px;
	max-width: 100%;
	font-size: 13px;
	font-weight: bold;
}

.position {
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	opacity: 0.7;
}

.handle {
	width: 36px;
	height: 4px;
	border-radius: 999px;
	background: var(--MI_THEME-divider);
}

.ellipsis {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.stage {
	position: relative;
	display: grid;
	place-items: center;
	margin: 0 12px;
	border-radius: 10px;
	overflow: clip;
	background: #000;
	aspect-ratio: 16 / 9;
	cursor: pointer;
}

.stageAudio {
	aspect-ratio: auto;
	height: min(150px, 25vh);
	background: linear-gradient(135deg, color-mix(in srgb, var(--MI_THEME-accent) 40%, #1b2233), #1b2233);

	> video {
		opacity: 0;
	}
}

.meta {
	min-width: 0;
	display: flex;
	flex-direction: column;
	padding: 12px 16px 0;
	line-height: 1.4;
}

.titleText {
	font-size: 17px;
	font-weight: bold;
}

.subtitle {
	font-size: 13px;
	opacity: 0.7;
}

.stageHidden {
	position: absolute;
	width: 1px;
	height: 1px;
	opacity: 0;
	pointer-events: none;
}

.video {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: contain;
}

.audioIcon {
	position: relative;
	font-size: 48px;
	color: #fff;
}

.cover {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	background: #000;
	color: #fff;
	font-size: 0.85em;
}

.body {
	padding: 6px 12px 12px;
}

.failed {
	font-size: 0.85em;
	color: var(--MI_THEME-error);
	text-align: center;
}

.seek {
	display: block;
	width: 100%;
	height: 24px;
	margin: 0;
	accent-color: var(--MI_THEME-accent);
}

.time {
	font-size: 0.8em;
	font-variant-numeric: tabular-nums;
	text-align: center;
	white-space: nowrap;
}

.times {
	display: flex;
	justify-content: space-between;
	margin-top: -4px;
	font-size: 0.75em;
	font-variant-numeric: tabular-nums;
	opacity: 0.7;
}

.controls {
	display: flex;
	justify-content: space-between;
	align-items: center;
}

.button {
	flex: none;
	display: grid;
	place-items: center;
	width: 44px;
	height: 44px;
	border-radius: 999px;
	font-size: 18px;
}

// 10 秒の戻し・送りの専用アイコンは文字コードが WebKit で漢字に置き換わる範囲にあるので使わない
.seekLabel {
	font-size: 11px;
	font-weight: bold;
	margin-left: 2px;
}

.playButton {
	width: 56px;
	height: 56px;
	font-size: 26px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.on {
	color: var(--MI_THEME-accent);
}

.pill {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 4px;

	> .time {
		min-width: 5.5em;
		padding: 0 4px;
	}
}

// 小さい表示の再生ボタンは他と同じ大きさ(全体の高さを抑える)
.pill > .playButton {
	width: 44px;
	height: 44px;
	font-size: 20px;
}

// 閉じるは、隣の操作から離す(誤タップを防ぐ)
.closeApart {
	margin-left: 20px;
}
</style>
