<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="headerTabs">
	<div class="_spacer" style="--MI_SPACER-w: 700px; --MI_SPACER-min: 14px;">
		<MkLoading v-if="loading"/>
		<div v-else-if="current == null">{{ i18n.ts._termsPage.notPublished }}</div>
		<div v-else-if="tab === 'history'" class="_gaps_s">
			<div v-for="(item, i) in history" :key="item.version" class="_panel _gaps_s" :class="$style.card">
				<div :class="$style.title">
					<b>{{ i18n.tsx._termsPage.versionN({ n: item.version }) }}</b>
					<span v-if="i === 0" :class="$style.badge">{{ i18n.ts._termsPage.current }}</span>
					<span :class="$style.date">{{ termsDate(item.publishedAt) }}</span>
				</div>
				<template v-if="i < history.length - 1">
					<MkTermsStats :added="item.added" :changed="item.changed" :removed="item.removed"/>
				</template>
				<ul v-if="termsSummaryLines(item.summary).length > 0" :class="$style.summary">
					<li v-for="(line, j) in termsSummaryLines(item.summary)" :key="j">{{ line }}</li>
				</ul>
				<div v-if="item.agreedAt" :class="$style.date">{{ i18n.tsx._termsPage.youAgreedAt({ date: termsDate(item.agreedAt) }) }}</div>
				<div class="_buttons">
					<MkButton v-if="i < history.length - 1" type="routerLink" :to="`/terms/diff?from=${history[i + 1].version}&to=${item.version}`">{{ i18n.tsx._termsPage.diffFrom({ n: history[i + 1].version }) }}</MkButton>
					<MkButton v-if="i === 0" @click="tab = 'terms'">{{ i18n.ts._termsPage.readThisVersion }}</MkButton>
					<MkButton v-else type="routerLink" :to="`/terms/v/${item.version}`">{{ i18n.ts._termsPage.readThisVersion }}</MkButton>
				</div>
			</div>
		</div>
		<div v-else class="_gaps_s">
			<div :class="$style.meta">
				<span>{{ i18n.tsx._termsPage.versionN({ n: current.version }) }}・{{ i18n.tsx._termsPage.publishedAt({ date: termsDate(current.publishedAt!) }) }}</span>
				<span v-if="$i && !pending">✓ {{ i18n.ts._termsPage.agreed }}</span>
				<MkA v-if="history.length > 1" class="_link" :to="`/terms/diff?from=${history[1].version}&to=${current.version}`">{{ i18n.ts._termsPage.diffFromPrevious }}</MkA>
			</div>
			<MkButton v-if="$i && pending" primary @click="checkTermsConsent()">{{ i18n.ts._termsPage.reviewAndAgree }}</MkButton>
			<template v-if="tab === 'guideline' && current.guidelineBody">
				<MkTermsBody :body="current.guidelineBody"/>
			</template>
			<template v-else>
				<MkTermsBody :body="current.termsBody"/>
				<div v-if="current.guidelineBody" class="_panel _gaps_s" :class="$style.card">
					<b>{{ i18n.ts._termsPage.guideline }}</b>
					<div>{{ i18n.ts._termsPage.guidelineLead }}</div>
					<div><MkButton @click="tab = 'guideline'">{{ i18n.ts._termsPage.readGuideline }}</MkButton></div>
				</div>
			</template>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkTermsBody from '@/components/MkTermsBody.vue';
import MkTermsStats from '@/components/MkTermsStats.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { checkTermsConsent, termsDate, termsSummaryLines } from '@/utility/terms-consent.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';

const props = withDefaults(defineProps<{
	initialTab?: 'terms' | 'guideline';
}>(), {
	initialTab: 'terms',
});

const tab = ref<string>(props.initialTab);
const loading = ref(true);
const current = ref<Misskey.entities.TermsCurrentResponse>(null);
const history = ref<Misskey.entities.TermsHistoryResponse>([]);
const pending = ref(false);

async function load() {
	[current.value, history.value] = await Promise.all([
		misskeyApi('terms/current'),
		misskeyApi('terms/history'),
	]);
	if ($i) pending.value = (await misskeyApi('terms/status')).pendingVersion != null;
	loading.value = false;
}

load();

const headerTabs = computed(() => [{
	key: 'terms',
	title: i18n.ts._termsPage.terms,
}, ...(current.value?.guidelineBody ? [{
	key: 'guideline',
	title: i18n.ts._termsPage.guideline,
}] : []), {
	key: 'history',
	title: i18n.ts._termsPage.history,
}]);

definePage(() => ({
	title: props.initialTab === 'guideline' ? i18n.ts._termsPage.guideline : i18n.ts._termsPage.terms,
	icon: 'ti ti-file-text',
}));
</script>

<style lang="scss" module>
.card {
	padding: 16px;
}

.title {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.badge {
	padding: 1px 8px;
	border-radius: 999px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 0.8em;
}

.date,
.meta {
	font-size: 0.85em;
	opacity: 0.75;
}

.meta {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 12px;
}

.summary {
	margin: 0;
	padding-left: 1.4em;
	line-height: 1.7;
}
</style>
