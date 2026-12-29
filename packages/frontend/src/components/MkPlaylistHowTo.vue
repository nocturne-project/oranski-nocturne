<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 曲の追加のしかた。投稿の動画の「…」→「プレイリストに追加」を図で見せる(押せない見本) -->
<template>
<section class="_panel" :class="[$style.root, { [$style.prominent]: prominent }]" data-playlist-howto :data-prominent="prominent">
	<b>{{ i18n.ts._playlist.howToTitle }}</b>
	<div :class="$style.figure" aria-hidden="true">
		<div :class="$style.video">
			<i class="ti ti-player-play-filled" :class="$style.play"></i>
			<span :class="$style.dots"><i class="ti ti-dots"></i></span>
			<span :class="[$style.step, $style.step1]">1</span>
		</div>
		<i class="ti ti-arrow-down" :class="$style.arrow"></i>
		<div :class="$style.menu">
			<div :class="$style.menuItem"><i class="ti ti-picture-in-picture-top"></i>{{ i18n.ts._miniPlayer.open }}</div>
			<div :class="[$style.menuItem, $style.chosen]"><i class="ti ti-playlist-add"></i>{{ i18n.ts._playlist.add }}<span :class="$style.step">2</span></div>
			<div :class="$style.menuItem"><i class="ti ti-eye-off"></i>{{ i18n.ts.hide }}</div>
		</div>
	</div>
	<div :class="$style.text">{{ i18n.ts._playlist.howToStep }}</div>
	<div :class="$style.note">{{ i18n.ts._playlist.howToNote }}</div>
</section>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineProps<{
	/** 曲がまだ無いときなど、目立たせる */
	prominent?: boolean;
}>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding: 14px;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.prominent {
	border: solid 2px var(--MI_THEME-accent);
}

.figure {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	pointer-events: none;
}

.video {
	position: relative;
	display: grid;
	place-items: center;
	width: 140px;
	height: 88px;
	border-radius: 8px;
	background: linear-gradient(135deg, #3a4560, #14181f);
	color: #fff;
}

.play {
	font-size: 26px;
	opacity: 0.8;
}

.dots {
	position: absolute;
	right: 6px;
	bottom: 6px;
	display: grid;
	place-items: center;
	width: 28px;
	height: 24px;
	border-radius: 6px;
	background: rgb(0 0 0 / 0.6);
	outline: solid 2px var(--MI_THEME-accent);
}

.arrow {
	opacity: 0.6;
}

.menu {
	min-width: 0;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 10px;
	padding: 4px;
	font-size: 0.8em;
}

.menuItem {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 4px 8px;
	white-space: nowrap;
	opacity: 0.6;
}

.chosen {
	border-radius: 6px;
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
	font-weight: bold;
	opacity: 1;
}

.step {
	display: grid;
	place-items: center;
	width: 18px;
	height: 18px;
	border-radius: 999px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 11px;
	font-weight: bold;
}

.step1 {
	position: absolute;
	right: -6px;
	bottom: 22px;
}

.text {
	font-size: 0.9em;
}

.note {
	font-size: 0.8em;
	opacity: 0.7;
}
</style>
