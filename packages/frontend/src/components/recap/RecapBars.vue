<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<svg role="img" :aria-label="label" :viewBox="`0 0 ${values.length * 24} ${height + 16}`" :class="$style.root">
	<template v-for="(v, i) in values" :key="i">
		<rect :x="i * 24 + 4" :y="height - barHeight(v)" width="16" :height="barHeight(v)" rx="4" :fill="i === top ? '#f0c674' : '#b88fdc'"/>
		<text v-if="labels[i]" :x="i * 24 + 12" :y="height + 13" text-anchor="middle" font-size="10" fill="#b9b1c8">{{ labels[i] }}</text>
	</template>
</svg>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { argmax } from './recap-format.js';

const props = defineProps<{
	values: number[];
	labels: string[];
	height: number;
	label: string;
}>();

const top = computed(() => argmax(props.values));

function barHeight(v: number): number {
	return Math.max(2, v / Math.max(1, ...props.values) * props.height);
}
</script>

<style lang="scss" module>
.root {
	display: block;
	width: 100%;
}
</style>
