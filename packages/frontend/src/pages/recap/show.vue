<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<RecapSheet v-if="shared == null">
		<div :class="ui.icon"><i class="ti ti-moon-stars"></i></div>
		<template v-if="error">
			<div :class="ui.muted">{{ error === 'SIGNIN_REQUIRED' ? i18n.ts._recap.signinRequired : i18n.ts._recap.notFound }}</div>
			<button v-if="$i == null" class="_button" :class="ui.primary" type="button" @click="signin">{{ i18n.ts.login }}</button>
		</template>
		<template v-else>
			<MkLoading/>
			<div :class="ui.muted">{{ i18n.ts._recap.collecting }}</div>
		</template>
	</RecapSheet>
	<RecapSheet v-else-if="!finished">
		<MkAvatar :class="ui.avatar" :user="shared.data.user"/>
		<div :class="ui.title">{{ i18n.tsx._recap.whose({ name: displayName }) }}</div>
		<div :class="ui.muted">{{ i18n.ts._recap.aboutVideo }}</div>
		<button class="_button" :class="ui.primary" type="button" @click="playing = true"><i class="ti ti-player-play-filled"></i> {{ i18n.ts._recap.play }}</button>
		<button v-if="canBattle" class="_button" :class="ui.button" type="button" :disabled="busy" @click="battle">{{ i18n.ts._recap.battleStart }}</button>
		<MkA v-if="shared.isOwner" to="/2026" class="_button" :class="ui.button">{{ i18n.ts._recap.seeMine }}</MkA>
	</RecapSheet>
	<RecapSheet v-else>
		<div :class="ui.title">{{ i18n.tsx._recap.endOf({ name: displayName }) }}</div>
		<RecapGrid :data="shared.data"/>
		<button v-if="canBattle" class="_button" :class="ui.primary" type="button" :disabled="busy" @click="battle">{{ i18n.ts._recap.battleStart }}</button>
		<div v-if="$i == null" :class="ui.muted">{{ i18n.ts._recap.battleLogin }}</div>
		<button class="_button" :class="ui.button" type="button" @click="again">{{ i18n.ts._recap.playAgain }}</button>
		<MkA v-if="shared.isOwner" to="/2026" class="_button" :class="ui.button">{{ i18n.ts._recap.seeMine }}</MkA>
	</RecapSheet>
	<RecapPlayer v-if="playing && shared" :data="shared.data" :battleable="canBattle" @close="playing = false" @finished="onFinished" @battle="battle"/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import RecapPlayer from '@/components/recap/RecapPlayer.vue';
import RecapSheet from '@/components/recap/RecapSheet.vue';
import RecapGrid from '@/components/recap/RecapGrid.vue';
import ui from '@/components/recap/recap-ui.module.scss';
import type { RecapShared } from '@/components/recap/recap-types.js';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { pleaseLogin } from '@/utility/please-login.js';

const props = defineProps<{
	slug: string;
}>();

const router = useRouter();
const shared = ref<RecapShared | null>(null);
const error = ref<string | null>(null);
const playing = ref(false);
const finished = ref(false);
const busy = ref(false);

const displayName = computed(() => shared.value ? shared.value.data.user.name || shared.value.data.user.username : '');
const canBattle = computed(() => shared.value != null && shared.value.canBattle && !shared.value.isOwner);

function signin() {
	pleaseLogin({ path: `/2026/${props.slug}` });
}

async function load() {
	shared.value = null;
	error.value = null;
	finished.value = false;
	playing.value = false;
	try {
		shared.value = await misskeyApi('recap/show', { slug: props.slug }) as unknown as RecapShared;
	} catch (err) {
		error.value = (err as { code?: string }).code ?? 'UNKNOWN';
	}
}

function onFinished() {
	playing.value = false;
	finished.value = true;
}

function again() {
	finished.value = false;
	playing.value = true;
}

async function battle() {
	if ($i == null) {
		playing.value = false;
		signin();
		return;
	}
	// 対決の URL を開いた人には、自分の数字も見える
	playing.value = false;
	const { canceled } = await os.confirm({ type: 'question', text: i18n.ts._recap.battleConfirm });
	if (canceled) return;
	busy.value = true;
	try {
		const res = await os.apiWithDialog('recap/battle-create', { slug: props.slug }) as unknown as { slug: string };
		playing.value = false;
		router.pushByPath(`/2026/vs/${res.slug}`);
	} finally {
		busy.value = false;
	}
}

watch(() => props.slug, load, { immediate: true });

definePage(() => ({
	title: i18n.ts._recap.title,
	icon: 'ti ti-sparkles',
}));
</script>
