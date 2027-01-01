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

	<div v-else :class="$style.videoRoot" data-video-poster :data-media-corners="corners.shown.value ? 'shown' : 'hidden'" @click="onPosterClick">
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
		>
			<source :src="video.url">
		</video>
		<button class="_button" :class="$style.playIconWrapper" :title="i18n.ts._miniPlayer.play" :aria-label="i18n.ts._miniPlayer.play" data-video-play @keydown.stop>
			<span :class="$style.playIcon" data-video-center><i class="ti ti-player-play" aria-hidden="true"></i></span>
		</button>
		<template v-if="corners.shown.value">
			<button :class="[$style.menu, $style.menuBottom]" class="_button" @click.stop="showMenu"><span :class="$style.menuFace" data-video-corner><i class="ti ti-dots" aria-hidden="true"></i></span></button>
			<button :class="[$style.menu, $style.miniButton]" class="_button" :title="i18n.ts._miniPlayer.open" :aria-label="i18n.ts._miniPlayer.open" data-mini-open @click.stop="playFileInMiniPlayer(video, true)" @keydown.stop><span :class="$style.menuFace" data-video-corner><i class="ti ti-picture-in-picture-top" aria-hidden="true"></i></span></button>
			<button :class="[$style.menu, $style.menuTop]" class="_button" @click.stop="hide = true"><span :class="$style.menuFace" data-video-corner><i class="ti ti-eye-off" aria-hidden="true"></i></span></button>
		</template>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, inject, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import type { MediaComponentExposes } from '@/types/media-component.js';
import bytes from '@/filters/bytes.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';
import { getFileMenu } from '@/utility/get-file-menu.js';
import { mediaNoteKey } from '@/utility/media-note.js';
import { useMediaCorners } from '@/utility/media-corners.js';
import { playFileInMiniPlayer } from '@/utility/mini-player-file.js';
import { shouldHideFileByDefault, canRevealFile } from '@/utility/sensitive-file.js';

const props = defineProps<{
	video: Misskey.entities.DriveFile;
}>();

// eslint-disable-next-line vue/no-setup-props-reactivity-loss
const mediaNote = inject(mediaNoteKey, null);
const hide = ref(shouldHideFileByDefault(props.video));
const playerEl = useTemplateRef('playerEl');
const corners = useMediaCorners(playerEl, () => true);

watch(hide, (v) => {
	if (v) corners.disarm();
});

async function reveal() {
	if (!(await canRevealFile(props.video))) {
		return;
	}

	hide.value = false;
}

// 再生はメディアプレイヤーで行う(全画面はプレイヤーの全画面ボタンだけ)
function play() {
	playFileInMiniPlayer(props.video, true);
}

// タッチ端末の 1 タップ目は角のボタンを出すだけ。中央の再生ボタンとキーボード操作はすぐ再生する
function onPosterClick(ev: MouseEvent) {
	const onCenter = (ev.target as Element).closest('[data-video-center]') != null;
	if (!corners.shown.value && !onCenter && ev.detail !== 0) {
		ev.stopPropagation();
		corners.arm();
		return;
	}
	play();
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
	background: #000;
	position: relative;
	width: 100%;
	height: 100%;
	object-fit: contain;
	cursor: pointer;
}

.video {
	display: block;
	height: 100%;
	width: 100%;
	object-fit: contain;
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

// 四隅のボタン: 押す領域は 44px、見える下地はどの隅も同じ 28px を角に寄せる
.menu {
	display: flex;
	position: absolute;
	width: 44px;
	height: 44px;
	padding: 0;
	color: #fff;
	font-size: 0.8em;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.menuFace {
	display: grid;
	place-items: center;
	width: 28px;
	height: 28px;
	background-color: rgba(0, 0, 0, 0.3);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
}

.menuBottom {
	bottom: 0;
	right: 0;
	align-items: flex-end;
	justify-content: flex-end;

	> .menuFace {
		border-radius: 8px 0 8px 0;
	}
}

.menuTop {
	top: 0;
	right: 0;
	align-items: flex-start;
	justify-content: flex-end;

	> .menuFace {
		border-radius: 0 8px 0 8px;
	}
}

.miniButton {
	top: 0;
	left: 0;
	align-items: flex-start;
	justify-content: flex-start;

	> .menuFace {
		border-radius: 8px 0 8px 0;
	}
}
</style>
