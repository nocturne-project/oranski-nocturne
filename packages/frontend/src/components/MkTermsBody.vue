<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="doc == null" class="_panel" :class="$style.card">
	<Mfm :text="body"/>
</div>
<div v-else class="_gaps_s">
	<div v-if="doc.intro.length > 0" :class="$style.intro">
		<Mfm v-for="(block, i) in doc.intro" :key="i" :text="block.items.join('\n')"/>
	</div>
	<div v-if="doc.sections.length > 1" :class="$style.chips">
		<button v-for="(section, i) in doc.sections" :key="i" class="_button" :class="$style.chip" @click="jump(i)">{{ section.title }}</button>
	</div>
	<section v-for="(section, i) in doc.sections" :key="i" :ref="el => sectionEls[i] = el as HTMLElement" class="_panel" :class="$style.card">
		<h2 :class="$style.h2">{{ section.title }}</h2>
		<template v-for="(block, j) in section.blocks" :key="j">
			<h3 v-if="block.type === 'h3'" :class="$style.h3">{{ block.items[0] }}</h3>
			<h4 v-else-if="block.type === 'h4'" :class="$style.h4">{{ block.items[0] }}</h4>
			<component :is="block.type" v-else-if="block.type === 'ol' || block.type === 'ul'" :class="$style.list">
				<li v-for="(item, k) in block.items" :key="k"><Mfm :text="item"/></li>
			</component>
			<p v-else :class="$style.p"><Mfm :text="block.items.join('\n')"/></p>
		</template>
	</section>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { parseTermsBody } from '@/utility/terms-body.js';

const props = defineProps<{
	body: string;
}>();

// 「## 」の見出しが無い本文(第1版)は、そのまま MFM で全文を出す
const doc = computed(() => parseTermsBody(props.body));
const sectionEls: HTMLElement[] = [];

function jump(i: number) {
	sectionEls[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
</script>

<style lang="scss" module>
.card {
	padding: 16px;
	line-height: 1.8;
	overflow-wrap: anywhere;
}

.intro {
	line-height: 1.8;
}

.chips {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.chip {
	padding: 6px 12px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 999px;
	font-size: 0.9em;
	text-align: center;
}

.card {
	scroll-margin-top: calc(var(--MI-stickyTop, 0px) + 8px);
}

.h2 {
	margin: 0 0 8px;
	font-size: 1.35em;
}

.h3 {
	margin: 16px 0 4px;
	font-size: 1.05em;
	color: var(--MI_THEME-accent);
}

.h4 {
	margin: 12px 0 4px;
	font-size: 1em;
}

.list {
	margin: 4px 0;
	padding-left: 1.5em;
}

.p {
	margin: 8px 0;
}
</style>
