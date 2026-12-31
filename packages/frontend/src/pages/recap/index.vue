<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<RecapSheet v-if="$i == null">
		<div :class="ui.icon"><i class="ti ti-moon-stars"></i></div>
		<div :class="ui.title">{{ i18n.ts._recap.title }}</div>
		<button class="_button" :class="ui.primary" type="button" @click="signin">{{ i18n.ts.login }}</button>
	</RecapSheet>
	<RecapSheet v-else-if="mine == null">
		<div :class="ui.icon"><i class="ti ti-moon-stars"></i></div>
		<div :class="ui.title">{{ i18n.ts._recap.title }}</div>
		<template v-if="failed">
			<div :class="ui.muted">{{ i18n.ts.somethingHappened }}</div>
			<button class="_button" :class="ui.button" type="button" @click="load">{{ i18n.ts.retry }}</button>
		</template>
		<template v-else>
			<MkLoading/>
			<div :class="ui.muted">{{ i18n.ts._recap.collecting }}</div>
		</template>
	</RecapSheet>
	<RecapSheet v-else-if="screen === 'entry'">
		<div :class="ui.icon"><i class="ti ti-moon-stars"></i></div>
		<div :class="ui.title">{{ i18n.ts._recap.title }}</div>
		<div :class="ui.muted">{{ i18n.ts._recap.entryLead }}</div>
		<button class="_button" :class="ui.primary" type="button" @click="playing = true"><i class="ti ti-player-play-filled"></i> {{ i18n.ts._recap.playFull }}</button>
		<button class="_button" :class="ui.button" type="button" @click="screen = 'result'">{{ i18n.ts._recap.resultOnly }}</button>
	</RecapSheet>
	<RecapSheet v-else>
		<div :class="ui.title">{{ mine.share ? i18n.ts._recap.urlReady : i18n.ts._recap.resultTitle }}</div>
		<RecapUrl v-if="shareUrl" :value="shareUrl"/>
		<RecapGrid :data="mine.data"/>
		<div>
			<div :class="ui.muted">{{ i18n.ts._recap.showToVisitors }}</div>
			<div :class="ui.checks">
				<label><input v-model="show.numbers" type="checkbox" :disabled="busy" @change="update"/>{{ i18n.ts._recap.showNumbers }}</label>
				<label><input v-model="show.notes" type="checkbox" :disabled="busy" @change="update"/>{{ i18n.ts._recap.showNotes }}</label>
				<label><input v-model="show.names" type="checkbox" :disabled="busy" @change="update"/>{{ i18n.ts._recap.showNames }}</label>
			</div>
			<div :class="ui.note">{{ i18n.ts._recap.privateNotice }}</div>
		</div>
		<button v-if="!mine.share" class="_button" :class="ui.primary" type="button" :disabled="busy" @click="issue"><i class="ti ti-link"></i> {{ i18n.ts._recap.issueUrl }}</button>
		<button class="_button" :class="mine.share ? ui.primary : ui.button" type="button" :disabled="busy" @click="post"><i class="ti ti-pencil"></i> {{ i18n.ts._recap.postNote }}</button>
		<button class="_button" :class="ui.button" type="button" @click="playing = true">{{ i18n.ts._recap.playAgain }}</button>
		<button v-if="mine.share || mine.hasBattle" class="_button" :class="ui.button" type="button" :disabled="busy" @click="unshare">{{ i18n.ts._recap.stopSharing }}</button>
	</RecapSheet>
	<RecapPlayer v-if="playing && mine" :data="mine.data" :owner="true" @close="playing = false" @finished="() => {}" @share="closeAndShare" @post="closeAndPost"/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from 'vue';
import RecapPlayer from '@/components/recap/RecapPlayer.vue';
import RecapSheet from '@/components/recap/RecapSheet.vue';
import RecapGrid from '@/components/recap/RecapGrid.vue';
import RecapUrl from '@/components/recap/RecapUrl.vue';
import ui from '@/components/recap/recap-ui.module.scss';
import { recapUrl } from '@/components/recap/recap-format.js';
import type { RecapMine, RecapShowOptions } from '@/components/recap/recap-types.js';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { pleaseLogin } from '@/utility/please-login.js';

const mine = ref<RecapMine | null>(null);
const failed = ref(false);
const busy = ref(false);
const playing = ref(false);
const screen = ref<'entry' | 'result'>('entry');
const show = reactive<RecapShowOptions>({ numbers: true, notes: true, names: false });
const shareUrl = computed(() => mine.value?.share ? recapUrl(mine.value.share.slug) : null);

function signin() {
	pleaseLogin({ path: '/2026' });
}

async function load() {
	failed.value = false;
	try {
		const res = await misskeyApi('recap/me', {}) as unknown as RecapMine;
		if (res.share) Object.assign(show, res.share.show);
		mine.value = res;
	} catch {
		failed.value = true;
	}
}

// 共有の URL は、この操作をしたときだけ作る
async function issue() {
	if (mine.value == null) return;
	busy.value = true;
	try {
		mine.value.share = await os.apiWithDialog('recap/share', { ...show }) as unknown as RecapMine['share'];
	} finally {
		busy.value = false;
	}
}

async function update() {
	const saved = mine.value?.share?.show;
	if (saved == null) return;
	try {
		await issue();
	} catch {
		// 保存できなかったら、サーバーに残っている公開範囲に戻す
		Object.assign(show, saved);
	}
}

async function unshare() {
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._recap.stopSharingConfirm });
	if (canceled || mine.value == null) return;
	busy.value = true;
	try {
		await os.apiWithDialog('recap/unshare', {});
		mine.value.share = null;
		mine.value.hasBattle = false;
	} finally {
		busy.value = false;
	}
}

function closeAndShare() {
	playing.value = false;
	screen.value = 'result';
}

// 投稿欄は再生画面の裏に開くので、先に閉じる
async function closeAndPost() {
	closeAndShare();
	await post();
}

async function post() {
	if (mine.value == null) return;
	if (mine.value.share == null) {
		const { canceled } = await os.confirm({ type: 'question', text: i18n.ts._recap.issueBeforePost });
		if (canceled) return;
		await issue();
	}
	if (shareUrl.value == null) return;
	await os.post({ initialText: `${i18n.ts._recap.postText} #ふりかえり2026\n${shareUrl.value}`, instant: true });
}

if ($i != null) load();

definePage(() => ({
	title: i18n.ts._recap.title,
	icon: 'ti ti-sparkles',
}));
</script>
