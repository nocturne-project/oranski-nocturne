<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader>
	<div class="_spacer" style="--MI_SPACER-w: 600px;">
		<MkLoading v-if="user == null || profile == null"/>
		<div v-else :class="$style.root">
			<MkInfo v-if="previewing">{{ previewAs === 'mutual' ? '相互フォローの人からの見え方です' : '相互フォローではない人からの見え方です' }}</MkInfo>
			<div v-if="profile.visible" :class="$style.cover" :style="profile.coverUrl ? { backgroundImage: `url(${JSON.stringify(profile.coverUrl)})` } : {}"></div>
			<div v-if="profile.status" :class="$style.status">{{ profile.status }}</div>
			<MkAvatar :class="$style.avatar" :user="user" :link="false" :preview="false"/>
			<b :class="$style.name">{{ user.name ?? user.username }}</b>
			<div :class="$style.sub">@{{ user.username }}{{ profile.visible && (previewing || userId !== $i.id) ? ' ・ 相互フォロー' : '' }}</div>
			<div :class="$style.sub"><i class="ti ti-lock"></i> {{ profile.visible ? 'このプロフィールは相互フォローにだけ表示' : 'チャットプロフィールは相互フォローになると表示されます' }}</div>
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
import { computed, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { ensureSignin } from '@/i.js';
import { definePage } from '@/page.js';
import MkInfo from '@/components/MkInfo.vue';

const $i = ensureSignin();

const props = defineProps<{
	userId: string;
	previewAs?: string;
}>();

const previewing = computed(() => props.userId === $i.id && (props.previewAs === 'mutual' || props.previewAs === 'stranger'));

const user = ref<Misskey.entities.UserDetailed | null>(null);
const profile = ref<any>(null);

watch(() => [props.userId, props.previewAs] as const, async ([userId]) => {
	profile.value = null;
	[user.value, profile.value] = await Promise.all([
		misskeyApi('users/show', { userId }),
		misskeyApi('chat/profile/show' as any, { userId, ...(previewing.value ? { previewAs: props.previewAs } : {}) } as any),
	]);
}, { immediate: true });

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
	margin-top: -28px;
	padding: 6px 14px;
	border-radius: 999px;
	background: var(--MI_THEME-panel);
	font-size: 13px;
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
