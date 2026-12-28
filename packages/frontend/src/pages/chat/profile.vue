<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :back="goBack">
	<div class="_spacer" style="--MI_SPACER-w: 600px;">
		<MkLoading v-if="user == null || profile == null"/>
		<div v-else :class="$style.root">
			<MkInfo v-if="previewing">{{ previewAs === 'mutual' ? '相互フォローの人からの見え方です' : '相互フォローではない人からの見え方です' }}</MkInfo>
			<div v-if="hasCover" :class="$style.cover" :style="{ backgroundImage: `url(${JSON.stringify(profile.coverUrl)})` }"></div>
			<div v-if="profile.status" :class="[$style.status, { [$style.onCover]: hasCover }]">{{ profile.status }}</div>
			<MkAvatar :class="$style.avatar" :user="user" :link="false" :preview="false"/>
			<b :class="$style.name">{{ user.name ?? user.username }}</b>
			<div :class="$style.sub">@{{ user.username }}{{ profile.visible && (previewing || userId !== $i.id) ? ' ・ 相互フォロー' : '' }}</div>
			<div v-if="!profile.visible" :class="$style.sub"><i class="ti ti-lock"></i> チャットプロフィールは相互フォローになると表示されます</div>
			<div v-if="profile.bio" :class="$style.bio">{{ profile.bio }}</div>
			<div v-if="!previewing" :class="$style.actions">
				<MkA v-if="userId !== $i.id" :class="$style.action" :to="`/chat/user/${userId}`"><span :class="$style.actionIcon"><i class="ti ti-message-circle"></i></span>トーク</MkA>
				<MkA v-else :class="$style.action" to="/chat/profile-edit"><span :class="$style.actionIcon"><i class="ti ti-pencil"></i></span>編集</MkA>
				<MkA :class="$style.action" :to="`/@${user.username}`"><span :class="$style.actionIcon"><i class="ti ti-user"></i></span>プロフィール</MkA>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onActivated, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { ensureSignin } from '@/i.js';
import { definePage } from '@/page.js';
import MkInfo from '@/components/MkInfo.vue';
import { useRouter } from '@/router.js';
import { chatProfileDraft } from './profile-draft.js';

const $i = ensureSignin();
const router = useRouter();

const props = defineProps<{
	userId: string;
	previewAs?: string;
}>();

const previewing = computed(() => props.userId === $i.id && (props.previewAs === 'mutual' || props.previewAs === 'stranger'));

const user = ref<Misskey.entities.UserDetailed | null>(null);
const loaded = ref<any>(null);
// 見え方の確認では、編集画面の未保存の値を重ねる。見えない相手には何も重ねない
const profile = computed(() => previewing.value && loaded.value?.visible ? { ...loaded.value, ...chatProfileDraft.value } : loaded.value);

// カバーが無いときは箱を出さない(一言の重なりも付けない)
const hasCover = computed(() => Boolean(profile.value?.visible && profile.value.coverUrl));

// アプリ内の移動で来たときは前の画面へ。直接開いて履歴がないときはチャット一覧へ
function goBack() {
	if (window.history.state?.id != null) {
		window.history.back();
	} else {
		router.replaceByPath('/chat');
	}
}

let latest = 0;

async function load() {
	const n = ++latest;
	const res = await Promise.all([
		misskeyApi('users/show', { userId: props.userId }),
		misskeyApi('chat/profile/show' as any, { userId: props.userId, ...(previewing.value ? { previewAs: props.previewAs } : {}) } as any),
	]);
	if (n !== latest) return;
	[user.value, loaded.value] = res;
}

watch(() => [props.userId, props.previewAs] as const, () => {
	loaded.value = null;
	load();
}, { immediate: true });

// 画面はキャッシュされるので、戻ってきたら取り直す(保存した直後の見え方が古いままになる)
let activatedOnce = false;
onActivated(() => {
	if (activatedOnce) load();
	activatedOnce = true;
});

definePage(() => ({
	title: 'チャットプロフィール',
	icon: 'ti ti-user-circle',
}));
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	text-align: center;
}

.cover {
	width: 100%;
	height: 200px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-accentedBg) center / cover no-repeat;
}

.status {
	padding: 6px 14px;
	border-radius: 999px;
	background: var(--MI_THEME-panel);
	font-size: 13px;
}

.onCover {
	margin-top: -28px;
}

.avatar {
	width: 96px;
	height: 96px;
}

.name {
	font-size: 20px;
}

.sub {
	font-size: 12px;
	opacity: 0.65;
}

.bio {
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	font-size: 14px;
}

.actions {
	display: flex;
	justify-content: center;
	gap: 80px;
	margin-top: 16px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.action {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	font-size: 12px;
}

.actionIcon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 48px;
	height: 48px;
	border-radius: 100%;
	background: var(--MI_THEME-buttonBg);
	font-size: 20px;
}
</style>
