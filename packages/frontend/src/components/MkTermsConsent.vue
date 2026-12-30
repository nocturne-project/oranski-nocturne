<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" :style="{ zIndex }" role="dialog" aria-modal="true" @click.capture="openOutside">
	<div :class="$style.scroll">
		<div v-if="view === 'summary'" class="_panel _gaps_s" :class="$style.card">
			<h1 :class="$style.h1">{{ i18n.ts._termsPage.newTitle }}</h1>
			<div :class="$style.meta">{{ meta }}</div>
			<MkTermsStats :added="status.added" :changed="status.changed" :removed="status.removed"/>
			<ul v-if="summary.length > 0" :class="$style.summary">
				<li v-for="(line, i) in summary" :key="i">{{ line }}</li>
			</ul>
			<div class="_buttons">
				<MkButton v-if="status.previousVersion != null" @click="showDiff">{{ i18n.ts._termsPage.seeDiff }}</MkButton>
				<MkButton @click="showFull">{{ i18n.ts._termsPage.readFull }}</MkButton>
			</div>
			<MkSwitch v-model="checked"><span :class="$style.phrases">{{ i18n.ts._termsPage.iAgree }}</span></MkSwitch>
			<MkButton primary full rounded :disabled="!checked" @click="agree">{{ i18n.ts._termsPage.agreeAndContinue }}</MkButton>
			<button class="_textButton" :class="$style.logout" @click="signout()">{{ i18n.ts._termsPage.logoutWithoutAgree }}</button>
			<div :class="[$style.note, $style.phrases]">{{ i18n.ts._termsPage.blockedNote }}</div>
		</div>
		<div v-else class="_gaps_s" :class="$style.reader">
			<MkButton @click="view = 'summary'"><i class="ti ti-chevron-left"></i> {{ i18n.ts._termsPage.back }}</MkButton>
			<MkTermsDiff v-if="view === 'diff' && diff" :diff="diff"/>
			<template v-else-if="view === 'full' && full">
				<h2>{{ i18n.ts._termsPage.terms }}</h2>
				<MkTermsBody :body="full.termsBody"/>
				<template v-if="full.guidelineBody">
					<h2>{{ i18n.ts._termsPage.guideline }}</h2>
					<MkTermsBody :body="full.guidelineBody"/>
				</template>
				<MkButton @click="view = 'summary'"><i class="ti ti-chevron-left"></i> {{ i18n.ts._termsPage.back }}</MkButton>
			</template>
			<MkLoading v-else/>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkTermsBody from '@/components/MkTermsBody.vue';
import MkTermsDiff from '@/components/MkTermsDiff.vue';
import MkTermsStats from '@/components/MkTermsStats.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { signout } from '@/signout.js';
import { i18n } from '@/i18n.js';
import { checkTermsConsent, termsDate, termsSummaryLines } from '@/utility/terms-consent.js';

const props = defineProps<{
	status: Misskey.entities.TermsStatusResponse;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const zIndex = os.claimZIndex('middle');
const view = ref<'summary' | 'diff' | 'full'>('summary');
const checked = ref(false);
const diff = ref<Misskey.entities.TermsDiffResponse | null>(null);
const full = ref<Misskey.entities.TermsShowResponse | null>(null);

const meta = computed(() => `${i18n.tsx._termsPage.versionN({ n: props.status.pendingVersion! })}・${i18n.tsx._termsPage.publishedAt({ date: termsDate(props.status.publishedAt!) })}`);
const summary = computed(() => termsSummaryLines(props.status.summary));

async function showDiff() {
	view.value = 'diff';
	diff.value ??= await misskeyApi('terms/diff', { from: props.status.previousVersion!, to: props.status.pendingVersion! });
}

async function showFull() {
	view.value = 'full';
	full.value ??= await misskeyApi('terms/show', { version: props.status.pendingVersion! });
}

// この画面は全面を覆うので、本文のリンクは新しいタブで開く
function openOutside(ev: MouseEvent) {
	const link = (ev.target as HTMLElement).closest('a');
	if (link == null || !link.href) return;
	ev.preventDefault();
	ev.stopPropagation();
	window.open(link.href, '_blank', 'noopener');
}

async function agree() {
	try {
		await os.apiWithDialog('terms/consent', { version: props.status.pendingVersion! });
		emit('closed');
	} catch {
		// 画面を開いている間に次の版が出たときは、今の版で出し直す
		emit('closed');
		await checkTermsConsent();
	}
}
</script>

<style lang="scss" module>
.root {
	position: fixed;
	inset: 0;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
}

.scroll {
	height: 100%;
	overflow: auto;
	overscroll-behavior: contain;
	box-sizing: border-box;
	padding: calc(16px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px));
	display: flex;
	flex-direction: column;
}

.h1,
.phrases {
	/* 幅があるときは 1 行。狭いときは文言の区切り(U+200B)と読点でだけ折り返し、語の途中で切らない */
	word-break: keep-all;
	overflow-wrap: anywhere;
}

.card {
	margin: auto;
	width: 100%;
	max-width: 480px;
	box-sizing: border-box;
	padding: 20px;
}

.reader {
	margin: 0 auto;
	width: 100%;
	max-width: 700px;
}

.h1 {
	margin: 0;
	font-size: 1.25em;
	text-wrap: balance;
}

.meta {
	font-size: 0.85em;
	opacity: 0.7;
}

.summary {
	margin: 0;
	padding-left: 1.4em;
	line-height: 1.7;
}

.logout {
	min-height: 44px;
	text-align: center;
}

.note {
	font-size: 0.85em;
	text-align: center;
	opacity: 0.7;
}
</style>
