<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<button class="_button" :class="$style.item" @click="editStatus">
		<span :class="[$style.bubble, { [$style.empty]: !myStatus }]">{{ myStatus || '一言を追加' }}</span>
		<MkAvatar :class="$style.avatar" :user="$i" :link="false" :preview="false"/>
		<span :class="$style.name">自分</span>
	</button>
	<MkA v-for="f in withStatus" :key="f.user.id" :class="$style.item" :to="`/chat/profile/${f.user.id}`">
		<span :class="$style.bubble">{{ f.status }}</span>
		<MkAvatar :class="$style.avatar" :user="f.user" :link="false" :preview="false"/>
		<span :class="$style.name">{{ f.chatName ?? f.user.name ?? f.user.username }}</span>
	</MkA>
</div>
</template>

<script lang="ts" setup>
import { computed, onActivated, onMounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import * as os from '@/os.js';

const $i = ensureSignin();

const myStatus = ref<string | null>(null);
const friends = ref<{ user: Misskey.entities.UserLite; status: string | null; chatName: string | null }[]>([]);
const withStatus = computed(() => friends.value.filter(f => f.status));

async function load() {
	const res = await misskeyApi('chat/friends' as any, { limit: 200 } as any) as any;
	myStatus.value = res.myStatus;
	friends.value = res.friends;
}

async function editStatus() {
	const { canceled, result } = await os.inputText({
		title: '一言(24時間で消えます)',
		default: myStatus.value ?? '',
		maxLength: 30,
	});
	if (canceled) return;
	await os.apiWithDialog('chat/profile/update' as any, { status: result ?? '' } as any);
	await load();
}

onMounted(load);
onActivated(load);
</script>

<style lang="scss" module>
.root {
	display: flex;
	gap: 8px;
	overflow-x: auto;
	padding: 4px 0;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.item {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	gap: 5px;
	width: 76px;
	font-size: 11px;
}

.bubble {
	max-width: 100%;
	box-sizing: border-box;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
	padding: 3px 8px;
	border: solid 1px transparent;
	border-radius: 999px;
	background: var(--MI_THEME-panel);
	font-size: 10px;
}

.empty {
	border: dashed 1px var(--MI_THEME-accent);
}

.avatar {
	width: 48px;
	height: 48px;
}

.name {
	max-width: 100%;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
