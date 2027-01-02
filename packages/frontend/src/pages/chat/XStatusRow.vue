<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.item">
		<button v-if="latestMine" class="_button" :aria-label="i18n.tsx._chatStatus.viewLarge({ name: i18n.ts._chatStatus.me })" @click="view($i, mine, true)">
			<XStatusBubble :entry="latestMine"/>
		</button>
		<button v-else class="_button" :class="[$style.bubble, $style.empty]" @click="compose"><i class="ti ti-camera"></i><span>{{ i18n.ts._chatStatus.add }}</span></button>
		<span :class="$style.dot"></span>
		<button class="_button" :aria-label="i18n.ts._chatStatus.add" @click="compose">
			<MkAvatar :class="$style.avatar" :user="$i" :link="false" :preview="false"/>
		</button>
		<span :class="$style.name">{{ i18n.ts._chatStatus.me }}</span>
	</div>
	<button v-for="f in withStatus" :key="f.user.id" class="_button" :class="$style.item" :aria-label="i18n.tsx._chatStatus.viewLarge({ name: f.user.name ?? f.user.username })" @click="view(f.user, f.statuses, false)">
		<XStatusBubble :entry="f.statuses.at(-1)!"/>
		<span :class="$style.dot"></span>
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
	gap: 5px;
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
	gap: 4px;
	width: 94px;
	font-size: 13px;
	text-align: center;

	&:hover {
		text-decoration: none;
	}
}

.bubble {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 2px;
	box-sizing: border-box;
	width: 90px;
	height: 54px;
	border-radius: 16px;
	background: var(--MI_THEME-panel);
	font-size: 12px;
	font-weight: bold;
}

.empty {
	border: dashed 1.5px var(--MI_THEME-accent);
}

.dot {
	width: 6px;
	height: 6px;
	border-radius: 999px;
	background: var(--MI_THEME-divider);
}

.avatar {
	width: 62px;
	height: 62px;
}

.name {
	max-width: 100%;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
