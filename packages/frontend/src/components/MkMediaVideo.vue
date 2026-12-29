<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	ref="playerEl"
	tabindex="0"
	:class="[
		$style.root,
		(video.isSensitive && prefer.s.highlightSensitiveMedia) && $style.sensitive,
	]"
	@contextmenu.stop="onContextmenu"
>
	<button v-if="hide" :class="$style.hidden" @click="reveal">
		<div :class="$style.hiddenTextWrapper">
			<b v-if="video.isSensitive" style="display: block;"><i class="ti ti-eye-exclamation"></i> {{ i18n.ts.sensitive }}{{ prefer.s.dataSaver.media ? ` (${i18n.ts.video}${video.size ? ' ' + bytes(video.size) : ''})` : '' }}</b>
			<b v-else style="display: block;"><i class="ti ti-movie"></i> {{ prefer.s.dataSaver.media && video.size ? bytes(video.size) : i18n.ts.video }}</b>
			<span style="display: block;">{{ i18n.ts.clickToShow }}</span>
		</div>
	</button>

	<!-- 再生を始めるまではサムネイルだけ。全画面表示は開かない -->
	<div v-else-if="!active" :class="$style.videoRoot" data-video-poster @click.stop="startInline">
		<img
			v-if="video.thumbnailUrl"
			:class="$style.video"
			:src="video.thumbnailUrl"
			:alt="video.comment ?? undefined"
		/>
		<video
			v-else
			:class="$style.video"
			:alt="video.comment"
			preload="metadata"
			playsinline
		>
			<source :src="video.url">
		</video>
		<button class="_button" :class="$style.playIconWrapper" :title="i18n.ts._miniPlayer.play" :aria-label="i18n.ts._miniPlayer.play" data-video-play>
			<span :class="$style.playIcon">
				<i class="ti ti-player-play"></i>
			</span>
		</button>
		<button :class="[$style.menu, $style.menuBottom]" class="_button" @click.stop="showMenu"><i class="ti ti-dots" style="vertical-align: middle;" aria-hidden="true"></i></button>
		<button :class="[$style.menu, $style.miniButton]" class="_button" :title="i18n.ts._miniPlayer.open" :aria-label="i18n.ts._miniPlayer.open" data-mini-open @click.stop="playFileInMiniPlayer(video, true)" @keydown.stop><i class="ti ti-picture-in-picture-top" style="vertical-align: middle;" aria-hidden="true"></i></button>
		<button :class="[$style.menu, $style.menuTop]" class="_button" @click.stop="hide = true"><i class="ti ti-eye-off" style="vertical-align: middle;" aria-hidden="true"></i></button>
	</div>

	<div v-else :class="[$style.videoRoot, $style.player, { [$style.native]: useNative }]" data-video-inline @click.stop @keydown.stop="showControls" @pointermove="showControls">
		<video
			ref="videoEl"
			:class="$style.video"
			:src="video.url"
			:alt="video.comment ?? undefined"
			:poster="video.thumbnailUrl ?? undefined"
			:controls="useNative"
			preload="auto"
			playsinline
			webkit-playsinline
			@click="onVideoClick"
			@play="onPlay"
			@pause="showControls"
		></video>
		<div v-if="!useNative" :class="[$style.controls, { [$style.controlsHidden]: !controlsShowing }]" @pointerdown="showControls">
			<XControls v-if="videoEl != null" v-model:volume="volume" skipAudioCheck>
				<template #right>
					<button class="_button" :class="[$style.barButton, $style.outsideFullscreen]" :aria-label="i18n.ts._miniPlayer.open" :title="i18n.ts._miniPlayer.open" data-mini-open @click="moveToMiniPlayer"><i class="ti ti-picture-in-picture-top" aria-hidden="true"></i></button>
					<button class="_button" :class="[$style.barButton, $style.outsideFullscreen]" :aria-label="i18n.ts.menu" :title="i18n.ts.menu" @click="showMenu"><i class="ti ti-dots" aria-hidden="true"></i></button>
					<button class="_button" :class="$style.barButton" :aria-label="i18n.ts._mediaControls.fullscreen" :title="i18n.ts._mediaControls.fullscreen" data-video-fullscreen @click="toggleFullscreen"><i class="ti ti-arrows-maximize" aria-hidden="true"></i></button>
				</template>
			</XControls>
		</div>
		<!-- ブラウザの操作部を使う設定: 全画面はそのボタンから。重ならないように下に並べる -->
		<div v-else :class="$style.nativeBar">
			<button class="_button" :class="[$style.barButton, $style.outsideFullscreen]" :aria-label="i18n.ts._miniPlayer.open" :title="i18n.ts._miniPlayer.open" data-mini-open @click="moveToMiniPlayer"><i class="ti ti-picture-in-picture-top" aria-hidden="true"></i></button>
			<button class="_button" :class="[$style.barButton, $style.outsideFullscreen]" :aria-label="i18n.ts.menu" :title="i18n.ts.menu" @click="showMenu"><i class="ti ti-dots" aria-hidden="true"></i></button>
		</div>
		<button v-if="useNative || controlsShowing" :class="[$style.menu, $style.menuTop]" class="_button" @click="hideVideo"><i class="ti ti-eye-off" style="vertical-align: middle;" aria-hidden="true"></i></button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, inject, computed, nextTick, onDeactivated, onBeforeUnmount, provide, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import type { MediaComponentExposes } from '@/types/media-component.js';
import bytes from '@/filters/bytes.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';
import { DI } from '@/di.js';
import XControls from '@/components/MkLightbox.item.controls.vue';
import { requestFullscreen, exitFullscreen } from '@/utility/fullscreen.js';
import { getFileMenu } from '@/utility/get-file-menu.js';
import { mediaNoteKey } from '@/utility/media-note.js';
import { playFileInMiniPlayer } from '@/utility/mini-player-file.js';
import { shouldHideFileByDefault, canRevealFile } from '@/utility/sensitive-file.js';

const props = defineProps<{
	video: Misskey.entities.DriveFile;
}>();

// eslint-disable-next-line vue/no-setup-props-reactivity-loss
const mediaNote = inject(mediaNoteKey, null);
const hide = ref(shouldHideFileByDefault(props.video));

const playerEl = useTemplateRef('playerEl');
const videoEl = useTemplateRef('videoEl');
provide(DI.mkLightboxItemMediaEl, computed(() => videoEl.value));

const active = ref(false);
const useNative = computed(() => prefer.s.useNativeUiForVideoAudioPlayer);
const volume = ref(0.25);
const controlsShowing = ref(true);
let controlsTimer: number | null = null;

function clearControlsTimer() {
	if (controlsTimer != null) window.clearTimeout(controlsTimer);
	controlsTimer = null;
}

// 再生中は少し待って操作部を隠す
function showControls() {
	controlsShowing.value = true;
	clearControlsTimer();
	controlsTimer = window.setTimeout(() => {
		if (videoEl.value != null && !videoEl.value.paused) controlsShowing.value = false;
	}, 3000);
}

function play() {
	videoEl.value?.play().catch(err => {
		if (_DEV_) console.warn('Failed to play media:', err);
	});
}

async function startInline() {
	active.value = true;
	await nextTick();
	play();
}

// ノート内で同時に鳴る動画は 1 つ
function onPlay() {
	for (const other of window.document.querySelectorAll<HTMLVideoElement>('[data-video-inline] video')) {
		if (other !== videoEl.value) other.pause();
	}
	showControls();
}

function onVideoClick() {
	if (useNative.value) return;
	if (!controlsShowing.value) {
		showControls();
		return;
	}
	if (videoEl.value?.paused) play();
	else videoEl.value?.pause();
}

function toggleFullscreen() {
	if (videoEl.value == null || playerEl.value == null) return;
	if (window.document.fullscreenElement != null) {
		exitFullscreen({ videoEl: videoEl.value });
	} else {
		requestFullscreen({ videoEl: videoEl.value, playerEl: playerEl.value });
	}
}

// 位置を引き継いでから、ノート内は止める
function moveToMiniPlayer() {
	playFileInMiniPlayer(props.video, true);
	videoEl.value?.pause();
}

function hideVideo() {
	clearControlsTimer();
	active.value = false;
	hide.value = true;
}

onDeactivated(() => videoEl.value?.pause());
onBeforeUnmount(clearControlsTimer);

async function reveal() {
	if (!(await canRevealFile(props.video))) {
		return;
	}

	hide.value = false;
}

function showMenu(ev: PointerEvent) {
	os.popupMenu(getFileMenu(props.video, (newHide) => { hide.value = newHide; }, { revealed: !hide.value, note: mediaNote?.value }), (ev.currentTarget ?? ev.target ?? undefined) as HTMLElement | undefined);
}

function onContextmenu(ev: PointerEvent) {
	os.contextMenu(getFileMenu(props.video, (newHide) => { hide.value = newHide; }, { revealed: !hide.value, note: mediaNote?.value }), ev);
}

defineExpose<MediaComponentExposes>({
	isRevealed: () => !hide.value,
});
</script>

<style lang="scss" module>
.root {
	container-type: inline-size;
	position: relative;
	overflow: clip;

	&:focus-visible {
		outline: none;
	}

	&:hover {
		.playIcon {
			scale: 1.2;
		}
	}
}

.sensitive {
	position: relative;

	&::after {
		content: "";
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		border-radius: inherit;
		box-shadow: inset 0 0 0 4px var(--MI_THEME-warn);
	}
}

.hidden {
	width: 100%;
	height: 100%;
	background: #000;
	border: none;
	outline: none;
	font: inherit;
	color: inherit;
	cursor: pointer;
	padding: 12px 0;
	display: flex;
	align-items: center;
	justify-content: center;
}

.hiddenTextWrapper {
	text-align: center;
	font-size: 0.8em;
	color: #fff;
}

.videoRoot {
	// MkMediaList が付ける拡大(zoom-in)のカーソルは、動画では使わない
	cursor: pointer;
	background: #000;
	position: relative;
	width: 100%;
	height: 100%;
	object-fit: contain;
}

.video {
	display: block;
	height: 100%;
	width: 100%;
	object-fit: contain;
}

// メニューやミニプレイヤーは全画面の要素の外に描かれて見えないので、全画面中は出さない
.root:fullscreen .outsideFullscreen {
	display: none;
}

.native {
	display: flex;
	flex-direction: column;

	> video {
		flex: 1;
		min-height: 0;
	}
}

.nativeBar {
	display: flex;
	justify-content: flex-end;
	color: #fff;
}

.controls {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	padding: 4px 6px;
	background: rgba(0, 0, 0, 0.6);
	color: #fff;
	font-size: 0.85em;
}

.controlsHidden {
	visibility: hidden;
}

.barButton {
	min-width: 32px;
	min-height: 32px;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

// 狭い枠ではボタンがはみ出さないように、音量の棒(消音は残る)、次に時間を出さない
@container (max-width: 420px) {
	.controls :global([data-controls-volume]) {
		display: none;
	}
}

@container (max-width: 279px) {
	.controls :global([data-controls-time]) {
		display: none;
	}
}

.playIconWrapper {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	display: grid;
	place-items: center;
}

.playIcon {
	display: grid;
	place-items: center;
	width: 50px;
	height: 50px;
	border-radius: 100%;
	font-size: 120%;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	scale: 1;
	transition: scale 100ms ease;
}

.menu {
	display: block;
	position: absolute;
	background-color: rgba(0, 0, 0, 0.3);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
	color: #fff;
	font-size: 0.8em;
	width: 28px;
	height: 28px;
	text-align: center;
}

.menuBottom {
	border-radius: 8px 0 8px 0;
	bottom: 0;
	right: 0;
}

.menuTop {
	border-radius: 0 8px 0 8px;
	top: 0;
	right: 0;
}

.miniButton {
	display: grid;
	place-items: center;
	border-radius: 8px 0 8px 0;
	top: 0;
	left: 0;
	width: 44px;
	height: 44px;
	font-size: 1em;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}
</style>
