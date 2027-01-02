<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.bar">
		<div :class="$style.emojis">
			<button v-for="r in quick" :key="r" class="_button" :class="[$style.emoji, { [$style.selected]: mine === normalize(r) }]" :aria-label="i18n.tsx._chatStatus.reactWith({ emoji: r })" :aria-pressed="mine === normalize(r)" :disabled="busy" @pointerdown.prevent @click="toggle(r)">
				<MkReactionIcon :reaction="r" :class="$style.icon"/>
			</button>
			<button ref="paletteButton" class="_button" :class="[$style.emoji, other != null ? $style.selected : $style.palette]" :aria-label="other != null ? i18n.tsx._chatStatus.reactWith({ emoji: other }) : i18n.ts._chatStatus.openPalette" :aria-pressed="other != null" :disabled="busy" @pointerdown.prevent @click="other != null ? toggle(other) : pick()">
				<MkReactionIcon v-if="other != null" :reaction="other" :class="$style.icon"/>
				<i v-else class="ti ti-plus"></i>
			</button>
		</div>
	</div>
	<div v-if="latest" :class="$style.sent" data-status-sent>
		<span :class="$style.time">{{ shortTime(new Date(latest.createdAt)) }}</span>
		<span :class="$style.bubble" class="_selectable">{{ latest.text }}</span>
	</div>
	<MkA v-if="latest" :class="$style.toChat" :to="`/chat/user/${user.id}`" @click="emit('leave')">{{ i18n.ts._chatStatus.viewInChat }}<i class="ti ti-chevron-right"></i></MkA>
	<form v-if="data?.canComment" :class="$style.form" @submit.prevent="send">
		<input v-model="text" :class="$style.input" type="text" maxlength="2000" enterkeyhint="send" autocomplete="off" :placeholder="i18n.tsx._chatStatus.commentPlaceholder({ name: user.name ?? user.username })" :aria-label="i18n.ts._chatStatus.comment" @focus="emit('typing', true)" @blur="emit('typing', false)" @keydown.stop="onKeydown">
		<!-- 押してもキーボードを閉じない -->
		<button class="_button" :class="$style.send" type="submit" :aria-label="i18n.ts._chatStatus.sendComment" :disabled="busy || text.trim() === ''" @pointerdown.prevent><i class="ti ti-send"></i></button>
	</form>
</div>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import { DEFAULT_EMOJIS } from '@@/js/const.js';
import { shortTime } from './status-media.js';
import type { StatusInteractions } from './status-media.js';
import MkA from '@/components/global/MkA.vue';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { reactionPicker } from '@/utility/reaction-picker.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import * as os from '@/os.js';

const props = defineProps<{
	statusId: string;
	user: Misskey.entities.UserLite;
	data: StatusInteractions | null;
}>();

const emit = defineEmits<{
	(ev: 'changed'): void;
	(ev: 'typing', value: boolean): void;
	(ev: 'leave'): void;
}>();

// 絵文字パレットの先頭 5 つ
const quick = computed(() => {
	const id = prefer.r.emojiPaletteForReaction.value;
	const palettes = prefer.r.emojiPalettes.value;
	const emojis = (id == null ? palettes[0] : palettes.find(p => p.id === id))?.emojis ?? [];
	return (emojis.length > 0 ? emojis : DEFAULT_EMOJIS).slice(0, 5);
});

// サーバーは異体字セレクタを除いて保存する(ReactionService.normalize と同じ条件)
function normalize(reaction: string) {
	return reaction.includes('\u200d') ? reaction : reaction.replace(/\ufe0f/g, '');
}

const mine = computed(() => props.data?.myReaction == null ? null : normalize(props.data.myReaction));

// 5 つに無いものを付けているときは、パレットのボタンに出す(押すと外れる)
const other = computed(() => mine.value != null && !quick.value.some(r => normalize(r) === mine.value) ? mine.value : null);
const latest = computed(() => props.data?.comments.at(-1) ?? null);
const text = ref('');
const busy = ref(false);
const paletteButton = useTemplateRef('paletteButton');

async function call(endpoint: string, params: Record<string, unknown>) {
	if (busy.value) return false;
	busy.value = true;
	try {
		await misskeyApi(endpoint as any, params as any);
		emit('changed');
		return true;
	} catch (err: any) {
		if (!err?.handledByTermsConsent) {
			const known: Record<string, string> = {
				NO_SUCH_STATUS: i18n.ts._chatStatus.disappeared,
				CANNOT_COMMENT: i18n.ts._chatStatus.cannotComment,
			};
			os.alert({ type: 'error', text: known[err?.code] ?? i18n.ts.somethingHappened });
		}
		return false;
	} finally {
		busy.value = false;
	}
}

// もう一度押すと外れ、別の絵文字を押すと差し替わる
function toggle(reaction: string) {
	if (mine.value === normalize(reaction)) {
		call('chat/status/unreact', { statusId: props.statusId });
	} else {
		call('chat/status/react', { statusId: props.statusId, reaction });
	}
}

function pick() {
	const statusId = props.statusId;
	reactionPicker.show(paletteButton.value, null, reaction => {
		call('chat/status/react', { statusId, reaction });
	});
}

async function send() {
	const value = text.value.trim();
	if (value === '') return;
	if (await call('chat/status/comment', { statusId: props.statusId, text: value })) text.value = '';
}

function onKeydown(ev: KeyboardEvent) {
	// 変換を決める Enter では送らない
	if (ev.key === 'Enter' && ev.isComposing) ev.preventDefault();
}

onUnmounted(() => emit('typing', false));
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: 6px;
	width: min(100%, 342px);
}

.bar {
	box-sizing: border-box;
	padding: 6px 8px;
	border-radius: 30px;
	background: rgba(255, 255, 255, 0.08);
}

.emojis {
	display: flex;
	justify-content: space-between;
}

.emoji {
	display: flex;
	flex: 0 1 46px;
	align-items: center;
	justify-content: center;
	min-width: 0;
	height: 46px;
	border-radius: 23px;
	color: #fff;
	font-size: 20px;
}

.icon {
	height: 28px;
	max-width: 40px;
	object-fit: contain;
	font-size: 26px;
	line-height: 1;
	pointer-events: none;
}

.palette {
	background: rgba(255, 255, 255, 0.18);
}

.selected {
	background: #be8ddf;
}

.sent {
	display: flex;
	justify-content: flex-end;
	align-items: flex-end;
	gap: 6px;
}

.time {
	font-size: 10px;
	color: #a79db8;
}

.bubble {
	max-width: 260px;
	max-height: 63px;
	overflow-y: auto;
	padding: 8px 14px;
	border-radius: 18px 18px 4px 18px;
	background: rgba(190, 141, 223, 0.34);
	font-size: 14px;
	line-height: 1.5;
	overflow-wrap: anywhere;
}

.toChat {
	display: flex;
	align-self: flex-end;
	align-items: center;
	gap: 2px;
	min-height: 28px;
	font-size: 12px;
	color: #be8ddf;
}

.form {
	display: flex;
	align-items: center;
	box-sizing: border-box;
	height: 44px;
	padding: 0 2px 0 16px;
	border-radius: 22px;
	background: rgba(255, 255, 255, 0.09);
}

.input {
	flex: 1;
	min-width: 0;
	border: 0;
	background: none;
	color: #fff;
	font: inherit;
	font-size: 16px;
	outline: none;
	-webkit-user-select: text;
	user-select: text;

	&::placeholder {
		color: #a79db8;
	}
}

.send {
	flex: none;
	width: 44px;
	height: 44px;
	text-align: center;
	color: #be8ddf;
	font-size: 20px;

	&:disabled {
		color: #7d7391;
	}
}
</style>
