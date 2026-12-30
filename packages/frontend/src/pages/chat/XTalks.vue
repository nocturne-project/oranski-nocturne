<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<div
		v-for="item in visibleHistory" :key="item.key" :class="$style.row" data-chat-talk-row
		@touchstart.stop.passive="touchStart($event, item)"
		@touchmove.stop.passive="touchMove($event)"
		@touchend.stop.passive="touchEnd"
		@touchcancel.stop.passive="touchEnd"
		@click.capture="onRowClick"
	>
		<button v-if="offsetOf(item) < 0" class="_button" :class="$style.hide" data-chat-talk-hide @click.stop="hide(item)"><i class="ti ti-eye-off"></i>非表示</button>
		<MkA :class="[$style.item, { [$style.dragging]: drag?.key === item.key }]" :style="{ transform: offsetOf(item) < 0 ? `translateX(${offsetOf(item)}px)` : undefined }" :to="item.message.toRoomId ? `/chat/room/${item.message.toRoomId}` : `/chat/user/${item.other!.id}`">
			<MkChatRoomIcon v-if="item.message.toRoomId" :room="item.message.toRoom ?? { iconUrl: null }" :class="$style.roomIcon"/>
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
	</div>
	<MkResult v-if="!initializing && visibleHistory.length === 0" type="empty" :text="i18n.ts._chat.noHistory"/>
	<MkLoading v-if="initializing"/>
	<Teleport to="body">
		<div v-if="toast" role="status" :class="$style.toast">
			<span>「{{ toast }}」を非表示にしました</span>
			<span :class="$style.toastSub">新しいメッセージが届くとまた表示します</span>
		</div>
	</Teleport>
</div>
</template>

<script lang="ts" setup>
import { pinNoticeText } from './chat-util.js';
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import * as os from '@/os.js';
import MkChatRoomIcon from '@/components/MkChatRoomIcon.vue';

const $i = ensureSignin();

type Talk = {
	id: string;
	key: string;
	message: Misskey.entities.ChatMessage;
	other: Misskey.entities.ChatMessage['fromUser'] | Misskey.entities.ChatMessage['toUser'] | null;
	isMe: boolean;
};

const history = ref<Talk[]>([]);
const counts = ref<Record<string, number>>({});
const initializing = ref(true);
let fetching = false;
let isActivated = true;

// 非表示にしたトーク。値は非表示にしたときの最新メッセージの ID で、それより新しいメッセージが来たらまた出す。
// 自分のレジストリに持つので、端末をまたいで効き、相手には影響しない
const HIDDEN = { scope: ['client', 'chat'], key: 'hiddenTalks' };
const hidden = ref<Record<string, string>>({});
let saving = 0;
const visibleHistory = computed(() => history.value.filter(item => !(hidden.value[item.key] != null && item.id <= hidden.value[item.key])));

async function fetchHidden(): Promise<Record<string, string>> {
	try {
		return await misskeyApi('i/registry/get', HIDDEN) as Record<string, string>;
	} catch (err: any) {
		if (err.code === 'NO_SUCH_KEY') return {};
		throw err;
	}
}

// 行を左にスワイプすると「非表示」が出る
const BUTTON_WIDTH = 88;
const EDGE = 24; // 画面の端から始まる操作は、端末の「戻る・進む」に譲る
const openKey = ref<string | null>(null);
const drag = ref<{ key: string; x: number } | null>(null);
let start: { key: string; x: number; y: number; base: number; axis: 'x' | 'y' | null } | null = null;
let swiped = false;

function offsetOf(item: Talk): number {
	if (drag.value?.key === item.key) return drag.value.x;
	return openKey.value === item.key ? -BUTTON_WIDTH : 0;
}

function touchStart(ev: TouchEvent, item: Talk) {
	swiped = false;
	start = null;
	if (ev.touches.length !== 1) return;
	const { clientX, clientY } = ev.touches[0];
	if (clientX < EDGE || clientX > window.innerWidth - EDGE) return;
	start = { key: item.key, x: clientX, y: clientY, base: openKey.value === item.key ? -BUTTON_WIDTH : 0, axis: null };
}

function touchMove(ev: TouchEvent) {
	if (start == null || ev.touches.length !== 1) return;
	const dx = ev.touches[0].clientX - start.x;
	const dy = ev.touches[0].clientY - start.y;
	if (start.axis == null) {
		if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
		start.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
	}
	if (start.axis === 'y') return;
	swiped = true;
	if (openKey.value !== start.key) openKey.value = null;
	drag.value = { key: start.key, x: Math.max(-BUTTON_WIDTH, Math.min(0, start.base + dx)) };
}

function touchEnd() {
	if (drag.value != null) openKey.value = drag.value.x < -BUTTON_WIDTH / 2 ? drag.value.key : null;
	drag.value = null;
	start = null;
}

// スワイプの直後と、ボタンが出ている間のタップは、トークを開かずに閉じるだけにする
function onRowClick(ev: MouseEvent) {
	if ((ev.target as HTMLElement).closest('[data-chat-talk-hide]')) return;
	if (!swiped && openKey.value == null) return;
	ev.preventDefault();
	ev.stopPropagation();
	if (!swiped) openKey.value = null;
	swiped = false;
}

const toast = ref<string | null>(null);
let toastTimer: number | null = null;

async function hide(item: Talk) {
	openKey.value = null;
	const before = hidden.value;
	hidden.value = { ...before, [item.key]: item.id };
	saving++;
	try {
		// 別の端末で非表示にした分を消さないように、読み直してから書く
		const value = { ...await fetchHidden(), [item.key]: item.id };
		await misskeyApi('i/registry/set', { ...HIDDEN, value });
		hidden.value = value;
	} catch {
		hidden.value = before;
		os.alert({ type: 'error', text: i18n.ts.somethingHappened });
		return;
	} finally {
		saving--;
	}
	toast.value = item.message.toRoom?.name ?? item.other!.name ?? item.other!.username;
	if (toastTimer != null) window.clearTimeout(toastTimer);
	toastTimer = window.setTimeout(() => { toast.value = null; }, 3000);
}

onUnmounted(() => {
	if (toastTimer != null) window.clearTimeout(toastTimer);
});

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
		const [userMessages, roomMessages, unread, hiddenTalks] = await Promise.all([
			misskeyApi('chat/history', { room: false, limit: 30 }),
			misskeyApi('chat/history', { room: true, limit: 30 }),
			misskeyApi('chat/unread-counts' as any, {} as any) as Promise<any>,
			fetchHidden(),
		]);
		counts.value = unread;
		if (saving === 0) hidden.value = hiddenTalks;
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
	openKey.value = null;
	toast.value = null;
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
.row {
	position: relative;
	overflow: clip;
	touch-action: pan-y;
}

.hide {
	position: absolute;
	top: 0;
	bottom: 0;
	right: 0;
	width: 88px;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 6px;
	background: #6d5a8f;
	color: #fff;
	font-size: 13px;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;

	> i {
		font-size: 22px;
	}
}

.toast {
	position: fixed;
	z-index: 2000000;
	left: 14px;
	right: 14px;
	bottom: calc(86px + env(safe-area-inset-bottom, 0px));
	max-width: 460px;
	margin: 0 auto;
	box-sizing: border-box;
	padding: 12px 16px;
	border-radius: 14px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
	display: flex;
	flex-direction: column;
	gap: 2px;
	font-size: 14px;
	pointer-events: none;
}

.toastSub {
	font-size: 13px;
	opacity: 0.75;
}

.item {
	position: relative;
	background: var(--MI_THEME-bg);
	transition: transform .2s ease;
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

.dragging {
	transition: none;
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
