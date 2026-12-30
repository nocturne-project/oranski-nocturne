<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<MkA v-for="item in history" :key="item.id" :class="$style.item" :to="item.message.toRoomId ? `/chat/room/${item.message.toRoomId}` : `/chat/user/${item.other!.id}`">
		<span v-if="item.message.toRoomId" :class="$style.roomIcon"><i class="ti ti-users-group"></i></span>
		<MkAvatar v-else-if="item.other" :class="$style.avatar" :user="item.other" indicator :link="false" :preview="false"/>
		<div :class="$style.body">
			<div :class="$style.name">
				<span v-if="item.message.toRoom">{{ item.message.toRoom.name }}</span>
				<MkUserName v-else :user="item.other!"/>
			</div>
			<div :class="$style.text"><span v-if="item.isMe && !item.message.isSystemMessage">あなた: </span><span v-else-if="item.message.toRoomId && !item.message.isSystemMessage">{{ item.message.fromUser.name ?? item.message.fromUser.username }}: </span>{{ preview(item.message) }}</div>
		</div>
		<div :class="$style.side">
			<MkTime :time="item.message.createdAt" mode="relative"/>
			<span v-if="counts[item.key]" :class="$style.badge">{{ counts[item.key] > 99 ? '99+' : counts[item.key] }}</span>
		</div>
	</MkA>
	<MkResult v-if="!initializing && history.length === 0" type="empty" :text="i18n.ts._chat.noHistory"/>
	<MkLoading v-if="initializing"/>
</div>
</template>

<script lang="ts" setup>
import { pinNoticeText } from './chat-util.js';
import { onActivated, onDeactivated, onMounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';

const $i = ensureSignin();

const history = ref<{
	id: string;
	key: string;
	message: Misskey.entities.ChatMessage;
	other: Misskey.entities.ChatMessage['fromUser'] | Misskey.entities.ChatMessage['toUser'] | null;
	isMe: boolean;
}[]>([]);
const counts = ref<Record<string, number>>({});
const initializing = ref(true);
let fetching = false;
let isActivated = true;

function preview(m: Misskey.entities.ChatMessage): string {
	const notice = pinNoticeText(m);
	if (notice != null) return notice;
	if ((m as any).meta?.type === 'stamp') return 'スタンプ';
	return m.text ?? (m.file ? 'ファイル' : '');
}

async function fetchHistory() {
	if (fetching) return;
	fetching = true;
	try {
		const [userMessages, roomMessages, unread] = await Promise.all([
			misskeyApi('chat/history', { room: false, limit: 30 }),
			misskeyApi('chat/history', { room: true, limit: 30 }),
			misskeyApi('chat/unread-counts' as any, {} as any) as Promise<any>,
		]);
		counts.value = unread;
		history.value = [...userMessages, ...roomMessages]
			.toSorted((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
			.map(m => {
				const other = m.toRoomId == null ? (m.fromUserId === $i.id ? m.toUser! : m.fromUser) : null;
				return { id: m.id, key: m.toRoomId ?? other!.id, message: m, other, isMe: m.fromUserId === $i.id };
			});
	} finally {
		fetching = false;
		initializing.value = false;
	}
}

onActivated(() => {
	isActivated = true;
	fetchHistory();
});

onDeactivated(() => {
	isActivated = false;
});

useInterval(() => {
	if (isActivated && !window.document.hidden) fetchHistory();
}, 1000 * 10, {
	immediate: false,
	afterMounted: true,
});

onMounted(fetchHistory);
</script>

<style lang="scss" module>
.item {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 10px 0;
	text-decoration: none;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;

	&:hover {
		text-decoration: none;
	}
}

.avatar, .roomIcon {
	flex: none;
	width: 52px;
	height: 52px;
}

.roomIcon {
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 100%;
	background: var(--MI_THEME-buttonBg);
	font-size: 22px;
}

.body {
	flex: 1;
	min-width: 0;
}

.name, .text {
	overflow: clip;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.name {
	font-weight: bold;
	font-size: 15px;
}

.text {
	font-size: 13px;
	opacity: 0.7;
}

.side {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: flex-end;
	gap: 5px;
	font-size: 11px;
	opacity: 0.9;
}

.badge {
	min-width: 20px;
	box-sizing: border-box;
	padding: 1px 6px;
	border-radius: 999px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-weight: bold;
	text-align: center;
}
</style>
