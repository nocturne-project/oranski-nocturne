<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.bubble, { [$style.plain]: !entry.media }]">
	<video v-if="entry.media?.type === 'video'" :key="entry.media.url" :class="$style.media" :src="entry.media.url" autoplay muted loop playsinline></video>
	<img v-else-if="entry.media" :class="$style.media" :src="entry.media.url" alt="">
	<span :class="[$style.over, { [$style.onMedia]: entry.media }]"><span :class="$style.clamp">{{ entry.text }}</span></span>
</span>
</template>

<script lang="ts" setup>
import type { StatusEntry } from './status-media.js';

defineProps<{ entry: StatusEntry }>();
</script>

<style lang="scss" module>
.bubble {
	position: relative;
	display: block;
	box-sizing: border-box;
	width: 90px;
	height: 54px;
	overflow: hidden;
	border-radius: 16px;
	font-size: 12px;
	font-weight: bold;
	line-height: 1.4;
	// iOS で角丸の中の動画がはみ出ないようにする
	isolation: isolate;
	transform: translateZ(0);
}

.plain {
	border: solid 1px var(--MI_THEME-divider);
	background: var(--MI_THEME-panel);
}

.media {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.over {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 0 6px;
}

.onMedia {
	background: rgba(12, 6, 24, 0.3);
	color: #fff;
	text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
}

.clamp {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 3;
	overflow: hidden;
	max-width: 100%;
	text-align: center;
	overflow-wrap: anywhere;
}
</style>
