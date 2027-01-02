<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" data-status-row="2">
	<div :class="$style.item">
		<button v-if="latestMine" class="_button" :class="$style.view" :aria-label="i18n.tsx._chatStatus.viewLarge({ name: i18n.ts._chatStatus.me })" @click="view($i, mine, true)">
			<span :class="$style.bubbleWrap">
				<XStatusBubble :entry="latestMine"/>
				<i v-if="mine.some(e => e.marked)" class="ti ti-heart-filled" :class="$style.mark" role="img" :aria-label="i18n.ts._chatStatus.hasResponse"></i>
			</span>
		</button>
		<button v-else class="_button" :class="$style.view" @click="compose"><span :class="$style.empty">{{ i18n.ts._chatStatus.add }}</span></button>
		<button class="_button" :aria-label="i18n.ts._chatStatus.add" @click="compose">
			<MkAvatar :class="$style.avatar" :user="$i" :link="false" :preview="false"/>
		</button>
		<span :class="$style.name">{{ i18n.ts._chatStatus.me }}</span>
	</div>
	<button v-for="f in withStatus" :key="f.user.id" class="_button" :class="$style.item" :aria-label="i18n.tsx._chatStatus.viewLarge({ name: f.user.name ?? f.user.username })" @click="view(f.user, f.statuses, false)">
		<span :class="$style.bubbleWrap">
			<XStatusBubble :entry="f.statuses.at(-1)!"/>
			<i v-if="f.statuses.some(e => e.marked)" class="ti ti-heart-filled" :class="$style.mark" role="img" :aria-label="i18n.ts._chatStatus.hasResponse"></i>
		</span>
		<MkAvatar :class="$style.avatar" :user="f.user" indicator :link="false" :preview="false"/>
		<span :class="$style.name">{{ f.user.name ?? f.user.username }}</span>
	</button>
</div>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import XStatusBubble from './status/XStatusBubble.vue';
import type { StatusEntry } from './status/status-media.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import * as os from '@/os.js';

const $i = ensureSignin();

type Friend = { user: Misskey.entities.UserLite; statuses: StatusEntry[] };

const mine = ref<StatusEntry[]>([]);
const friends = ref<Friend[]>([]);
const latestMine = computed(() => mine.value.at(-1));
const withStatus = computed(() => friends.value.filter(f => f.statuses.length > 0));

async function load() {
	const res = await misskeyApi('chat/friends' as any, { limit: 200 } as any) as any;
	mine.value = res.myStatuses;
	friends.value = res.friends;
}

function compose() {
	const { dispose } = os.popup(defineAsyncComponent(() => import('./status/XStatusCompose.vue')), { current: mine.value }, {
		posted: () => { load(); },
		closed: () => dispose(),
	});
}

function view(user: Misskey.entities.UserLite, entries: StatusEntry[], own: boolean) {
	const { dispose } = os.popup(defineAsyncComponent(() => import('./status/XStatusViewer.vue')), {
		user,
		entries,
		own,
	}, {
		changed: () => { load(); },
		closed: () => dispose(),
	});
}

// 開いたままでも、期限が過ぎたものは取り直して消す
let timer: number | null = null;

function start() {
	load();
	if (timer == null) timer = window.setInterval(() => { if (window.document.visibilityState === 'visible') load(); }, 60_000);
}

function stop() {
	if (timer != null) window.clearInterval(timer);
	timer = null;
}

onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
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
	text-align: center;

	&:hover {
		text-decoration: none;
	}
}

// 見た目は小さいまま、上下の空きの分だけ押せる範囲を広げる(下のアイコンには重ねない)
.view {
	position: relative;
	max-width: 100%;

	&::after {
		content: '';
		position: absolute;
		inset: -4px 0 -5px;
	}
}

// 寸法は XStatusBubble の吹き出しと同じにする
.empty {
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	height: 36px;
	max-width: 100%;
	overflow: clip;
	white-space: nowrap;
	padding: 0 6px;
	border: dashed 1px var(--MI_THEME-accent);
	border-radius: 14px;
	background: var(--MI_THEME-panel);
	font-size: 10px;
}

.bubbleWrap {
	position: relative;
	display: flex;
	justify-content: center;
	max-width: 100%;
}

.mark {
	position: absolute;
	right: -3px;
	bottom: -4px;
	color: #ff6f9f;
	font-size: 13px;
	filter: drop-shadow(0 0 1px var(--MI_THEME-bg)) drop-shadow(0 0 1px var(--MI_THEME-bg));
	pointer-events: none;
}

.avatar {
	width: 48px;
	height: 48px;
}

.name {
	max-width: 100%;
	line-height: 1.4;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
