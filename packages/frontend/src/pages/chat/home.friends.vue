<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<input v-model="query" :class="$style.search" type="search" placeholder="フレンドを検索">
	<XStatusRow/>
	<div :class="$style.count">相互フォロー {{ total }}人</div>
	<div>
		<div v-for="f in friends" :key="f.user.id" :class="$style.item">
			<MkA :to="`/chat/profile/${f.user.id}`" aria-label="プロフィール">
				<MkAvatar :class="$style.avatar" :user="f.user" :link="false" :preview="false"/>
			</MkA>
			<MkA :class="$style.body" :to="`/chat/user/${f.user.id}`">
				<div :class="$style.name">{{ f.chatName ?? f.user.name ?? f.user.username }}</div>
				<div :class="$style.acct">@{{ f.user.username }}</div>
			</MkA>
		</div>
	</div>
	<MkResult v-if="!fetching && friends.length === 0" type="empty" text="相互フォローの人がいません"/>
</div>
</template>

<script lang="ts" setup>
import { onMounted, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { debounce } from 'throttle-debounce';
import XStatusRow from './XStatusRow.vue';
import { misskeyApi } from '@/utility/misskey-api.js';

const query = ref('');
const total = ref(0);
const fetching = ref(true);
const friends = ref<{ user: Misskey.entities.UserLite; chatName: string | null }[]>([]);

async function load() {
	const res = await misskeyApi('chat/friends' as any, { query: query.value || undefined, limit: 200 } as any) as any;
	total.value = res.total;
	friends.value = res.friends;
	fetching.value = false;
}

watch(query, debounce(300, load));
onMounted(load);
</script>

<style lang="scss" module>
.search {
	height: 40px;
	padding: 0 14px;
	border: none;
	border-radius: 10px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	font-size: 16px;
}

.count {
	font-size: 12px;
	opacity: 0.7;
}

.item {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 8px 0;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.avatar {
	width: 48px;
	height: 48px;
}

.body {
	flex: 1;
	min-width: 0;
	min-height: 44px;
	text-decoration: none;

	&:hover {
		text-decoration: none;
	}
}

.name {
	font-weight: bold;
}

.acct {
	font-size: 12px;
	opacity: 0.6;
}
</style>
