<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div :class="$style.filters" role="group">
		<button v-for="f in filters" :key="f.key" class="_button" :class="[$style.filter, { [$style.active]: filter === f.key }]" :aria-pressed="filter === f.key" @click="filter = f.key">{{ f.label }}</button>
	</div>
	<div v-if="hunks.length === 0" style="opacity: 0.7;">{{ i18n.ts._termsPage.noDiff }}</div>
	<div v-for="(hunk, i) in hunks" :key="i" class="_panel" :class="$style.hunk">
		<div :class="$style.title">
			<span>{{ partName[hunk.part] }}<template v-if="hunk.heading">・{{ hunk.heading }}</template></span>
			<span :class="$style.kind">{{ i18n.ts._termsPage[hunk.kind] }}</span>
		</div>
		<div v-if="hunk.before.length > 0" :class="[$style.row, $style.before]">
			<span :class="$style.label">{{ i18n.ts._termsPage.beforeLabel }}</span>
			<del><template v-for="(line, j) in hunk.before" :key="j">{{ line }}<br></template></del>
		</div>
		<div v-if="hunk.after.length > 0" :class="[$style.row, $style.after]">
			<span :class="$style.label">{{ i18n.ts._termsPage.afterLabel }}</span>
			<ins :class="$style.ins"><template v-for="(line, j) in hunk.after" :key="j">{{ line }}<br></template></ins>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	diff: Misskey.entities.TermsDiffResponse;
}>();

const partName = {
	terms: i18n.ts._termsPage.terms,
	guideline: i18n.ts._termsPage.guideline,
};
const filters = [
	{ key: 'all', label: i18n.ts._termsPage.all },
	{ key: 'terms', label: partName.terms },
	{ key: 'guideline', label: partName.guideline },
] as const;

const filter = ref<typeof filters[number]['key']>('all');
const hunks = computed(() => props.diff.hunks.filter(x => filter.value === 'all' || x.part === filter.value));
</script>

<style lang="scss" module>
.filters {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.filter {
	min-height: 36px;
	padding: 6px 14px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 999px;
	text-align: center;
}

.active {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.hunk {
	padding: 12px;
	overflow-wrap: anywhere;
}

.title {
	display: flex;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 8px;
	font-weight: bold;
}

.kind {
	flex-shrink: 0;
	font-size: 0.85em;
	color: var(--MI_THEME-accent);
}

.row {
	display: flex;
	gap: 8px;
	padding: 8px;
	border-radius: 6px;
	line-height: 1.7;
}

.row + .row {
	margin-top: 4px;
}

.before {
	background: rgb(255 140 60 / 16%);
}

.after {
	background: rgb(90 160 255 / 18%);
}

.label {
	flex-shrink: 0;
	opacity: 0.7;
}

.ins {
	text-decoration: none;
}
</style>
