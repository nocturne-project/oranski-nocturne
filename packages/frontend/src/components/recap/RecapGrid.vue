<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="ui.grid">
	<div v-for="item in items" :key="item.label">{{ item.label }}<strong>{{ item.value }}</strong></div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { num } from './recap-format.js';
import type { RecapData } from './recap-types.js';
import ui from './recap-ui.module.scss';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	data: RecapData;
}>();

const items = computed(() => {
	const d = props.data;
	const t = i18n.ts._recap;
	return [
		d.notes && { label: t.sumNotes, value: num(d.notes.total) },
		d.active && { label: t.sumActive, value: i18n.tsx._recap.days({ n: num(d.active.days) }) },
		d.popular && d.popular.reactions > 0 && { label: t.sumPopular, value: num(d.popular.reactions) },
		d.illust && { label: t.sumPictures, value: i18n.tsx._recap.pictures({ n: num(d.illust.count) }) },
		d.follow && { label: t.sumFollowers, value: `+${i18n.tsx._recap.people({ n: num(d.follow.followers) })}` },
		d.tags?.[0] && { label: t.sumTag, value: `#${d.tags[0].tag}` },
	].filter(x => x != null && typeof x === 'object') as { label: string; value: string }[];
});
</script>
