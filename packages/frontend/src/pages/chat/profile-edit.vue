<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :actions="headerActions">
	<div class="_spacer" style="--MI_SPACER-w: 600px;">
		<MkLoading v-if="loading"/>
		<div v-else class="_gaps">
			<div :class="$style.cover" :style="coverUrl ? { backgroundImage: `url(${JSON.stringify(coverUrl)})` } : {}"></div>
			<div class="_buttons">
				<MkButton rounded @click="chooseCover"><i class="ti ti-photo"></i> カバーを変更</MkButton>
				<MkButton v-if="coverFileId" rounded @click="removeCover">カバーを外す</MkButton>
				<MkButton rounded link to="/settings/profile">アイコンを変更</MkButton>
			</div>
			<MkInput v-model="name" :max="64">
				<template #label>チャットでの名前</template>
				<template #caption>空欄ならプロフィールの名前を使います</template>
			</MkInput>
			<MkInput v-model="status" :max="30">
				<template #label>一言（アイコンの吹き出し）</template>
				<template #caption>24時間で消えます</template>
			</MkInput>
			<MkTextarea v-model="bio" :max="512">
				<template #label>自己紹介</template>
			</MkTextarea>
			<MkInfo>一言とプロフィールを見られる人: 相互フォローのみ</MkInfo>
			<MkButton primary rounded @click="save">保存</MkButton>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkInfo from '@/components/MkInfo.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { selectFile } from '@/utility/drive.js';
import { ensureSignin } from '@/i.js';
import { definePage } from '@/page.js';
import * as os from '@/os.js';

const $i = ensureSignin();

const loading = ref(true);
const name = ref('');
const bio = ref('');
const status = ref('');
let savedStatus = '';
const coverFileId = ref<string | null>(null);
const coverUrl = ref<string | null>(null);

onMounted(async () => {
	const p = await misskeyApi('chat/profile/show' as any, { userId: $i.id } as any) as any;
	name.value = p.name ?? '';
	bio.value = p.bio ?? '';
	status.value = savedStatus = p.status ?? '';
	coverFileId.value = p.coverFileId;
	coverUrl.value = p.coverUrl;
	loading.value = false;
});

async function chooseCover(ev: PointerEvent) {
	const file = await selectFile({ anchorElement: ev.currentTarget ?? ev.target, multiple: false, label: 'カバー' });
	coverFileId.value = file.id;
	coverUrl.value = file.url;
}

function removeCover() {
	coverFileId.value = null;
	coverUrl.value = null;
}

async function save() {
	await os.apiWithDialog('chat/profile/update' as any, {
		name: name.value,
		bio: bio.value,
		coverFileId: coverFileId.value,
		// 一言は変えたときだけ送る(保存のたびに 24 時間が延びないように)
		...(status.value !== savedStatus ? { status: status.value } : {}),
	} as any);
	savedStatus = status.value;
}

const headerActions = computed(() => []);

definePage(() => ({
	title: 'チャット用プロフィール',
	icon: 'ti ti-user-circle',
}));
</script>

<style lang="scss" module>
.cover {
	height: 160px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-accentedBg) center / cover no-repeat;
}
</style>
