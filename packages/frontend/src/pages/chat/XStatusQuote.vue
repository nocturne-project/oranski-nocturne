<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span v-if="gone" :class="$style.gone" data-chat-status-quote>{{ i18n.ts._chatStatus.disappeared }}</span>
<button v-else class="_button" :class="$style.root" data-chat-status-quote @click.stop="open">
	<span v-if="quote.media" :class="$style.thumb">
		<video v-if="quote.media.type === 'video'" :class="$style.media" :src="`${quote.media.url}#t=0.001`" preload="metadata" muted playsinline></video>
		<img v-else :class="$style.media" :src="quote.media.url" alt="">
	</span>
	<span :class="$style.body">
		<span :class="$style.label">{{ quote.ownerId === $i.id ? i18n.ts._chatStatus.replyToYou : i18n.tsx._chatStatus.replyTo({ name: quote.name ?? '' }) }}</span>
		<span :class="$style.text">{{ quote.text }}</span>
	</span>
</button>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, onUnmounted, ref } from 'vue';
import type { StatusMedia } from './status/status-media.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import * as os from '@/os.js';

export type StatusQuote = {
	ownerId: string;
	deleted: boolean;
	statusId?: string;
	name?: string;
	text?: string;
	expiresAt?: string;
	media?: StatusMedia | null;
};

const props = defineProps<{ quote: StatusQuote }>();

const $i = ensureSignin();

// 開いたままでも、期限が過ぎたら「消えました」にする
const now = ref(Date.now());
const timer = window.setInterval(() => { now.value = Date.now(); }, 30_000);
onUnmounted(() => window.clearInterval(timer));
// ここから開いて自分で消したとき
const removed = ref(false);
const gone = computed(() => removed.value || props.quote.deleted || new Date(props.quote.expiresAt!).getTime() <= now.value);

async function open() {
	const own = props.quote.ownerId === $i.id;
	const user = own ? $i : await misskeyApi('users/show', { userId: props.quote.ownerId });
	const { dispose } = os.popup(defineAsyncComponent(() => import('./status/XStatusViewer.vue')), {
		user,
		entries: [{ id: props.quote.statusId!, text: props.quote.text!, expiresAt: props.quote.expiresAt!, media: props.quote.media ?? null }],
		own,
	}, {
		changed: () => { if (own) removed.value = true; },
		closed: () => dispose(),
	});
}
</script>

<style lang="scss" module>
.root,
.gone {
	display: flex;
	align-items: center;
	gap: 10px;
	box-sizing: border-box;
	margin-bottom: 4px;
	padding: 6px 14px 6px 8px;
	border-left: solid 3px var(--MI_THEME-accent);
	border-radius: 4px 12px 12px 4px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 6%, transparent);
	text-align: left;
}

.root {
	min-width: 190px;
	max-width: 250px;
	min-height: 44px;
}

.gone {
	min-height: 34px;
	padding-left: 14px;
	border-left-color: var(--MI_THEME-divider);
	font-size: 12px;
	opacity: 0.75;
}

.thumb {
	position: relative;
	flex: none;
	width: 40px;
	height: 52px;
	overflow: hidden;
	border-radius: 8px;
	isolation: isolate;
}

.media {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.body {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.label {
	font-size: 11px;
	color: var(--MI_THEME-accent);
}

.text {
	font-size: 13px;
	overflow-wrap: anywhere;
}
</style>
