<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.bubble, { [$style.withMedia]: entry.media }]" data-status-bubble>
	<video v-if="entry.media?.type === 'video'" :key="entry.media.url" :class="$style.media" :src="entry.media.url" autoplay muted loop playsinline></video>
	<img v-else-if="entry.media" :class="$style.media" :src="entry.media.url" alt="">
	<span :class="$style.text">{{ entry.text }}</span>
</span>
</template>

<script lang="ts" setup>
import type { StatusEntry } from './status-media.js';

defineProps<{ entry: StatusEntry }>();
</script>

<style lang="scss" module>
// 幅 76px、文字は 2 行まで。短い一言も同じ高さにして、横に並んだアイコンの位置をそろえる
.bubble {
	position: relative;
	display: flex;
	flex-direction: column;
	justify-content: center;
	box-sizing: border-box;
	height: 36px;
	max-width: 76px;
	overflow: hidden;
	padding: 0 6px;
	border: solid 1px transparent;
	border-radius: 14px;
	background: var(--MI_THEME-panel);
	font-size: 10px;
	// iOS で角丸の中の動画がはみ出ないようにする
	isolation: isolate;
	transform: translateZ(0);
}

// 写真・動画は文字の長さに関わらず、いちばん広い幅にする
.withMedia {
	width: 76px;
	color: #fff;
}

.media {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	// 白い文字が読めるように暗くする
	filter: brightness(0.7);
	pointer-events: none;
}

.text {
	position: relative;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow: hidden;
	// 区切りの無い長い英単語も 2 行に分ける
	overflow-wrap: anywhere;
	// 行の高さを文字より大きくして、「j」などの下端を欠けさせない
	line-height: 14px;
	text-align: center;
}
</style>
