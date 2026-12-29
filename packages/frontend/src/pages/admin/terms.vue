<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer" style="--MI_SPACER-w: 700px; --MI_SPACER-min: 14px;">
		<MkLoading v-if="data == null"/>
		<div v-else class="_gaps">
			<b>{{ i18n.tsx._termsPage.draftOfVersion({ n: nextVersion }) }}</b>
			<div :class="$style.chips" role="group">
				<button v-for="p in parts" :key="p.key" class="_button" :class="[$style.chip, { [$style.active]: part === p.key }]" :aria-pressed="part === p.key" @click="part = p.key">{{ p.label }}</button>
			</div>
			<MkTextarea v-if="part === 'terms'" v-model="termsBody" tall code>
				<template #label>{{ i18n.ts._termsPage.body }}（{{ i18n.ts._termsPage.terms }}）</template>
				<template #caption>{{ i18n.ts._termsPage.bodyCaption }}</template>
			</MkTextarea>
			<MkTextarea v-else v-model="guidelineBody" tall code>
				<template #label>{{ i18n.ts._termsPage.body }}（{{ i18n.ts._termsPage.guideline }}）</template>
				<template #caption>{{ i18n.ts._termsPage.bodyCaption }}</template>
			</MkTextarea>
			<MkTextarea v-model="summary">
				<template #label>{{ i18n.ts._termsPage.summaryLabel }}</template>
			</MkTextarea>
			<div class="_buttons">
				<MkButton @click="makeSummary">{{ i18n.ts._termsPage.makeSummary }}</MkButton>
				<MkButton @click="checkDiff">{{ i18n.ts._termsPage.checkDiff }}</MkButton>
				<MkButton @click="saveDraft">{{ i18n.ts._termsPage.saveDraft }}</MkButton>
				<MkButton primary :disabled="termsBody.trim() === ''" @click="confirming = true">{{ i18n.ts._termsPage.publish }}</MkButton>
			</div>
			<div v-if="confirming" class="_panel _gaps_s" :class="$style.card">
				<div>{{ i18n.ts._termsPage.publishConfirm }}</div>
				<div class="_buttons">
					<MkButton @click="confirming = false">{{ i18n.ts.cancel }}</MkButton>
					<MkButton danger @click="publish">{{ i18n.ts._termsPage.publishAndNotify }}</MkButton>
				</div>
			</div>
			<MkTermsDiff v-if="diff" :diff="diff"/>

			<div class="_panel _gaps_s" :class="$style.card">
				<b>{{ i18n.ts._termsPage.exemptUsers }}</b>
				<div style="font-size: 0.85em; opacity: 0.75;">{{ i18n.ts._termsPage.exemptUsersCaption }}</div>
				<div v-for="user in data.exemptUsers" :key="user.id" :class="$style.user">
					<MkA :to="`/admin/user/${user.id}`" :class="$style.userName">@{{ user.username }}</MkA>
					<MkButton small danger @click="removeExempt(user.id)">{{ i18n.ts.remove }}</MkButton>
				</div>
				<div><MkButton @click="addExempt"><i class="ti ti-plus"></i> {{ i18n.ts.add }}</MkButton></div>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkTermsDiff from '@/components/MkTermsDiff.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';

const data = ref<Misskey.entities.AdminTermsShowResponse | null>(null);
const part = ref<'terms' | 'guideline'>('terms');
const parts = [
	{ key: 'terms', label: i18n.ts._termsPage.terms },
	{ key: 'guideline', label: i18n.ts._termsPage.guideline },
] as const;
const termsBody = ref('');
const guidelineBody = ref('');
const summary = ref('');
const confirming = ref(false);
const diff = ref<Misskey.entities.TermsDiffResponse | null>(null);

const nextVersion = computed(() => data.value?.draft?.version ?? (data.value?.current?.version ?? 0) + 1);

async function load() {
	const res = await misskeyApi('admin/terms/show');
	const source = res.draft ?? res.current;
	termsBody.value = source?.termsBody ?? '';
	guidelineBody.value = source?.guidelineBody ?? '';
	summary.value = res.draft?.summary ?? '';
	data.value = res;
}

async function reloadExempt() {
	const res = await misskeyApi('admin/terms/show');
	data.value = res;
}

function preview() {
	return os.apiWithDialog('admin/terms/preview', { termsBody: termsBody.value, guidelineBody: guidelineBody.value });
}

async function makeSummary() {
	summary.value = (await preview()).summaryDraft;
}

async function checkDiff() {
	diff.value = (await preview()).diff;
}

function save() {
	return misskeyApi('admin/terms/save-draft', { termsBody: termsBody.value, guidelineBody: guidelineBody.value, summary: summary.value });
}

async function saveDraft() {
	await os.promiseDialog(save());
}

async function publish() {
	await os.promiseDialog(save().then(() => misskeyApi('admin/terms/publish')));
	confirming.value = false;
	diff.value = null;
	await load();
}

async function addExempt() {
	const user = await os.selectUser({ localOnly: true, includeSelf: true });
	await os.apiWithDialog('admin/terms/exempt/add', { userId: user.id });
	await reloadExempt();
}

async function removeExempt(userId: string) {
	await os.apiWithDialog('admin/terms/exempt/remove', { userId });
	await reloadExempt();
}

load();

definePage(() => ({
	title: i18n.ts._termsPage.terms,
	icon: 'ti ti-file-text',
}));
</script>

<style lang="scss" module>
.chips {
	display: flex;
	gap: 8px;
}

.chip {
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

.card {
	padding: 16px;
}

.user {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.userName {
	overflow-wrap: anywhere;
}
</style>
