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
// 大きさは写真・動画を入れる前の一言の吹き出し(文字 1 行の丸い形)
.bubble {
	position: relative;
	display: block;
	box-sizing: border-box;
	max-width: 76px;
	overflow: hidden;
	padding: 3px 8px;
	border: solid 1px transparent;
	border-radius: 999px;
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
	text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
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
	display: block;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
	text-align: center;
}
</style>
