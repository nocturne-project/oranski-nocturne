<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="online != null || pinned != null" :class="$style.root">
	<!-- 0 人でも欄は残す。消すと、機能が無いのか誰もいないのかが分からない -->
	<div v-if="online != null" :class="$style.online" data-chat-online>
		<span :class="$style.onlineLabel">{{ i18n.ts._chat.onlineMembers }} {{ online.length }}</span>
		<MkA v-for="user in online" :key="user.id" :class="$style.onlineUser" :to="userPage(user)" :title="`@${user.username}`">
			<MkAvatar :class="$style.avatar" :user="user" :indicator="true"/>
		</MkA>
		<MkA v-if="$i?.hideOnlineStatus" :class="[$style.onlineNote, $style.onlineNoteLink]" to="/settings/privacy">{{ i18n.ts._chat.onlineMembersYouAreHidden }}</MkA>
		<span v-else-if="online.length === 0" :class="$style.onlineNote">{{ i18n.ts._chat.onlineMembersHiddenExcluded }}</span>
	</div>
	<div v-if="pinned != null" :class="$style.pinned" data-chat-pinned>
		<button class="_button" :class="$style.pinnedBody" :aria-expanded="expanded" @click="expanded = !expanded">
			<i class="ti ti-pin" :class="$style.pinIcon" :aria-label="i18n.ts._chat.pinnedMessage"></i>
			<span :class="[$style.pinnedText, { [$style.expanded]: expanded }]"><MkUserName v-if="pinned.fromUser" :user="pinned.fromUser" :class="$style.pinnedName"/> {{ pinnedText }}</span>
		</button>
		<button class="_button" :class="$style.pinnedMenu" :title="i18n.ts.menu" :aria-label="i18n.ts.menu" @click="showMenu"><i class="ti ti-dots"></i></button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import type { NormalizedChatMessage } from './room.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const props = defineProps<{
	room: Misskey.entities.ChatRoom;
	pinned: NormalizedChatMessage | Misskey.entities.ChatMessageLite | null;
}>();

const emit = defineEmits<{
	(ev: 'unpin'): void;
}>();

// null は取得前
const online = ref<Misskey.entities.UserLite[] | null>(null);
const expanded = ref(false);

watch(() => props.pinned?.id, () => { expanded.value = false; });

const pinnedText = computed(() => {
	if (props.pinned == null) return '';
	return props.pinned.text ?? props.pinned.file?.name ?? '';
});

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
watch(() => props.room.id, () => { online.value = null; fetchOnline(); });

function showMenu(ev: PointerEvent) {
	os.popupMenu([{
		text: i18n.ts._chat.unpinMessage,
		icon: 'ti ti-pinned-off',
		action: () => { emit('unpin'); },
	}], ev.currentTarget ?? ev.target);
}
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
	min-height: 44px;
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

.onlineNote {
	flex: none;
	margin-left: 4px;
	font-size: 12px;
	opacity: 0.7;
}

.onlineNoteLink {
	display: flex;
	align-items: center;
	min-height: 44px;
	color: var(--MI_THEME-link);
	opacity: 1;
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

.pinned {
	display: flex;
	align-items: flex-start;
}

.pinnedBody {
	display: flex;
	flex: 1;
	gap: 8px;
	min-width: 0;
	min-height: 44px;
	padding: 12px;
	font-size: 13px;
	text-align: left;
	-webkit-touch-callout: none;
}

.pinIcon {
	flex: none;
	margin-top: 2px;
	color: var(--MI_THEME-accent);
}

.pinnedText {
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.expanded {
	max-height: 30dvh;
	overflow-y: auto;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	-webkit-user-select: text;
	user-select: text;
}

.pinnedName {
	font-weight: bold;
}

.pinnedMenu {
	flex: none;
	width: 44px;
	height: 44px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}
</style>
