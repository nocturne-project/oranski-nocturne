<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps">
	<MkInfo v-if="sent">{{ i18n.ts._contactForm.sent }}</MkInfo>
	<form v-else class="_gaps" @submit.prevent="submit">
		<div>{{ $i ? i18n.ts._contactForm.descriptionLoggedIn : i18n.ts._contactForm.description }}</div>
		<MkTextarea v-model="body" :max="MAX_LENGTH">
			<template #label>{{ i18n.ts._contactForm.body }}</template>
			<template #caption>{{ body.length }} / {{ MAX_LENGTH }}</template>
		</MkTextarea>
		<MkInput v-model="email" type="email" autocomplete="email">
			<template #label>{{ i18n.ts._contactForm.email }}</template>
			<template #caption>{{ i18n.ts._contactForm.emailDescription }}</template>
		</MkInput>
		<MkCaptcha v-if="instance.enableHcaptcha" ref="hcaptcha" v-model="hCaptchaResponse" provider="hcaptcha" :sitekey="instance.hcaptchaSiteKey"/>
		<MkCaptcha v-if="instance.enableMcaptcha" ref="mcaptcha" v-model="mCaptchaResponse" provider="mcaptcha" :sitekey="instance.mcaptchaSiteKey" :instanceUrl="instance.mcaptchaInstanceUrl"/>
		<MkCaptcha v-if="instance.enableRecaptcha" ref="recaptcha" v-model="reCaptchaResponse" provider="recaptcha" :sitekey="instance.recaptchaSiteKey"/>
		<MkCaptcha v-if="instance.enableTurnstile" ref="turnstile" v-model="turnstileResponse" provider="turnstile" :sitekey="instance.turnstileSiteKey"/>
		<MkCaptcha v-if="instance.enableTestcaptcha" ref="testcaptcha" v-model="testcaptchaResponse" provider="testcaptcha" :sitekey="null"/>
		<MkButton type="submit" primary rounded :disabled="!canSubmit" style="margin: 0 auto;">
			<i class="ti ti-send"></i> {{ i18n.ts.send }}
		</MkButton>
	</form>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkCaptcha from '@/components/MkCaptcha.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const MAX_LENGTH = 1500;

const body = ref('');
const email = ref('');
const sending = ref(false);
const sent = ref(false);

const hcaptcha = useTemplateRef('hcaptcha');
const mcaptcha = useTemplateRef('mcaptcha');
const recaptcha = useTemplateRef('recaptcha');
const turnstile = useTemplateRef('turnstile');
const testcaptcha = useTemplateRef('testcaptcha');

const hCaptchaResponse = ref<string | null>(null);
const mCaptchaResponse = ref<string | null>(null);
const reCaptchaResponse = ref<string | null>(null);
const turnstileResponse = ref<string | null>(null);
const testcaptchaResponse = ref<string | null>(null);

const canSubmit = computed(() => !sending.value &&
	body.value.trim() !== '' &&
	body.value.length <= MAX_LENGTH &&
	(!instance.enableHcaptcha || !!hCaptchaResponse.value) &&
	(!instance.enableMcaptcha || !!mCaptchaResponse.value) &&
	(!instance.enableRecaptcha || !!reCaptchaResponse.value) &&
	(!instance.enableTurnstile || !!turnstileResponse.value) &&
	(!instance.enableTestcaptcha || !!testcaptchaResponse.value));

function errorText(code: string | undefined): string {
	switch (code) {
		case 'EMPTY_BODY': return i18n.ts._contactForm.emptyBody;
		case 'INVALID_EMAIL': return i18n.ts._contactForm.invalidEmail;
		case 'CAPTCHA_FAILED': return i18n.ts._contactForm.captchaFailed;
		case 'TOO_MANY_MESSAGES':
		case 'RATE_LIMIT_EXCEEDED':
		case 'BRIEF_REQUEST_INTERVAL': return i18n.ts._contactForm.tooMany;
		default: return i18n.ts._contactForm.failed;
	}
}

async function submit() {
	if (!canSubmit.value) return;
	sending.value = true;
	try {
		await misskeyApi('contact/send', {
			body: body.value,
			email: email.value.trim() === '' ? null : email.value.trim(),
			'hcaptcha-response': hCaptchaResponse.value,
			'm-captcha-response': mCaptchaResponse.value,
			'g-recaptcha-response': reCaptchaResponse.value,
			'turnstile-response': turnstileResponse.value,
			'testcaptcha-response': testcaptchaResponse.value,
		});
		sent.value = true;
	} catch (err) {
		// captcha の応答は 1 回しか使えないので取り直す
		for (const captcha of [hcaptcha, mcaptcha, recaptcha, turnstile, testcaptcha]) {
			captcha.value?.reset();
		}
		os.alert({ type: 'error', text: errorText((err as { code?: string }).code) });
	} finally {
		sending.value = false;
	}
}
</script>
