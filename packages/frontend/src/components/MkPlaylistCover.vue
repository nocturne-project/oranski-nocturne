<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 曲やプレイリストの四角いカバー。画像が無い・読み込めないときは、色の面に印を出す -->
<template>
<span :class="$style.root" :style="{ '--hue': hue }" data-playlist-cover :data-cover="urls.length > 0 ? 'image' : 'art'" aria-hidden="true">
	<span v-if="urls.length > 0" :class="[$style.images, { [$style.mosaic]: urls.length === 4 }]">
		<img v-for="u in urls" :key="u" :class="$style.image" :src="u" alt="" loading="lazy" decoding="async" draggable="false" @error="broken.add(u)"/>
	</span>
	<i v-else class="ti" :class="[$style.icon, icon]"></i>
</span>
</template>

<script lang="ts" setup>
import { computed, reactive } from 'vue';

const props = defineProps<{
	/** 1 枚か、4 枚で田の字にする */
	images: (string | null)[];
	icon: string;
	/** 代わりの面の色を決める文字列 */
	seed: string;
}>();

const broken = reactive(new Set<string>());

const urls = computed(() => {
	const list = [...new Set(props.images.filter((x): x is string => x != null && !broken.has(x)))];
	return list.length >= 4 ? list.slice(0, 4) : list.slice(0, 1);
});

const hue = computed(() => [...props.seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7));
</script>

<style lang="scss" module>
.root {
	position: relative;
	display: grid;
	place-items: center;
	flex: none;
	aspect-ratio: 1;
	overflow: clip;
	border-radius: 8px;
	container-type: inline-size;
	background: linear-gradient(135deg, hsl(var(--hue) 55% 48%), hsl(calc(var(--hue) + 50) 60% 24%));
	color: #fff;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.images {
	position: absolute;
	inset: 0;
	display: grid;
	background: #000;
}

.mosaic {
	grid-template-columns: 1fr 1fr;
	grid-template-rows: 1fr 1fr;
}

.image {
	width: 100%;
	height: 100%;
	min-width: 0;
	min-height: 0;
	object-fit: cover;
	pointer-events: none;
}

.icon {
	font-size: 42cqi;
}
</style>
