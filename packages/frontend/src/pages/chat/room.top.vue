<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="online.length > 0" :class="$style.root">
	<div :class="$style.online">
		<span :class="$style.onlineLabel">{{ i18n.ts._chat.onlineMembers }} {{ online.length }}</span>
		<MkA v-for="user in online" :key="user.id" :class="$style.onlineUser" :to="userPage(user)" :title="`@${user.username}`">
			<MkAvatar :class="$style.avatar" :user="user" :indicator="true"/>
		</MkA>
	</div>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const props = defineProps<{
	room: Misskey.entities.ChatRoom;
}>();

const online = ref<Misskey.entities.UserLite[]>([]);

async function fetchOnline() {
	if (window.document.hidden) return;
	const memberships = await misskeyApi('chat/rooms/members', { roomId: props.room.id, limit: 100 });
	// owner は members に含まれない。オンライン状態を隠している人は 'unknown' になるので出ない
	const users = [props.room.owner, ...memberships.map(m => m.user!)];
	const fresh = await misskeyApi('users/show', { userIds: users.map(u => u.id) });
	online.value = fresh.filter(u => u.onlineStatus === 'online');
}

let timer: number | null = null;

function start() {
	if (timer != null) return;
	fetchOnline();
	timer = window.setInterval(fetchOnline, 60 * 1000);
}

function stop() {
	if (timer == null) return;
	window.clearInterval(timer);
	timer = null;
}

onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
watch(() => props.room.id, () => { online.value = []; fetchOnline(); });
</script>

<style lang="scss" module>
.root {
	background: var(--MI_THEME-panel);
	border-bottom: solid 0.5px var(--MI_THEME-divider);
}

.online {
	display: flex;
	align-items: center;
	overflow-x: auto;
	padding: 0 8px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.onlineLabel {
	flex: none;
	margin-right: 4px;
	font-size: 12px;
	opacity: 0.7;
}

.onlineUser {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 44px;
	height: 44px;
}

.avatar {
	width: 30px;
	height: 30px;
}
</style>
