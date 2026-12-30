<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer" style="--MI_SPACER-w: 700px; --MI_SPACER-min: 14px;">
		<MkLoading v-if="doc == null"/>
		<div v-else class="_gaps_s">
			<div v-if="until" class="_panel _gaps_s" :class="$style.banner">
				<b>{{ i18n.ts._termsPage.pastVersion }}</b>
				<div>{{ i18n.tsx._termsPage.effectivePeriod({ from: termsDate(doc.publishedAt!), to: termsDate(until) }) }}</div>
				<div><MkButton type="routerLink" to="/terms">{{ i18n.ts._termsPage.readCurrent }}</MkButton></div>
			</div>
			<MkTermsBody :body="doc.termsBody"/>
			<template v-if="doc.guidelineBody">
				<h2>{{ i18n.ts._termsPage.guideline }}</h2>
				<MkTermsBody :body="doc.guidelineBody"/>
			</template>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkTermsBody from '@/components/MkTermsBody.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { termsDate } from '@/utility/terms-consent.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	version: string;
}>();

const doc = ref<Misskey.entities.TermsShowResponse | null>(null);
const until = ref<string | null>(null);

watch(() => props.version, async () => {
	const version = Number(props.version);
	const [shown, history] = await Promise.all([
		misskeyApi('terms/show', { version }),
		misskeyApi('terms/history'),
	]);
	until.value = history.find(x => x.version === version + 1)?.publishedAt ?? null;
	doc.value = shown;
}, { immediate: true });

definePage(() => ({
	title: i18n.tsx._termsPage.versionN({ n: props.version }),
	icon: 'ti ti-file-text',
}));
</script>

<style lang="scss" module>
.banner {
	padding: 16px;
	border: solid 1px var(--MI_THEME-accent);
}
</style>
