<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer _gaps_s" style="--MI_SPACER-w: 700px; --MI_SPACER-min: 14px;">
		<div><MkButton type="routerLink" to="/terms">{{ i18n.ts._termsPage.terms }}</MkButton></div>
		<MkLoading v-if="history == null"/>
		<template v-else-if="history.length > 1">
			<div :class="$style.selects">
				<MkSelect v-model="fromVersion" :items="items">
					<template #label>{{ i18n.ts._termsPage.before }}</template>
				</MkSelect>
				<MkSelect v-model="toVersion" :items="items">
					<template #label>{{ i18n.ts._termsPage.after }}</template>
				</MkSelect>
			</div>
			<template v-if="diff">
				<div class="_panel _gaps_s" :class="$style.card">
					<b>{{ i18n.ts._termsPage.summaryOfVersion }}</b>
					<MkTermsStats :added="diff.added" :changed="diff.changed" :removed="diff.removed"/>
					<ul v-if="summary.length > 0" :class="$style.summary">
						<li v-for="(line, i) in summary" :key="i">{{ line }}</li>
					</ul>
				</div>
				<MkTermsDiff :diff="diff"/>
			</template>
		</template>
		<div v-else>{{ i18n.ts._termsPage.noDiff }}</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkTermsDiff from '@/components/MkTermsDiff.vue';
import MkTermsStats from '@/components/MkTermsStats.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { termsSummaryLines } from '@/utility/terms-consent.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	from?: string;
	to?: string;
}>();

const history = ref<Misskey.entities.TermsHistoryResponse | null>(null);
const fromVersion = ref(Number(props.from ?? 0));
const toVersion = ref(Number(props.to ?? 0));
const diff = ref<Misskey.entities.TermsDiffResponse | null>(null);

const items = computed(() => (history.value ?? []).map(x => ({ label: i18n.tsx._termsPage.versionN({ n: x.version }), value: x.version })));
const summary = computed(() => termsSummaryLines(history.value?.find(x => x.version === toVersion.value)?.summary ?? ''));

watch([fromVersion, toVersion], async ([from, to]) => {
	if (from < 1 || to < 1) return;
	diff.value = await misskeyApi('terms/diff', { from, to });
}, { immediate: true });

misskeyApi('terms/history').then(res => {
	history.value = res;
	if (res.length > 1) {
		if (toVersion.value < 1) toVersion.value = res[0].version;
		if (fromVersion.value < 1) fromVersion.value = res[1].version;
	}
});

definePage(() => ({
	title: i18n.ts._termsPage.diffTitle,
	icon: 'ti ti-file-diff',
}));
</script>

<style lang="scss" module>
.selects {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 8px;
}

.card {
	padding: 16px;
}

.summary {
	margin: 0;
	padding-left: 1.4em;
	line-height: 1.7;
}
</style>
