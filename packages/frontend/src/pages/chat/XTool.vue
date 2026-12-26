<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.head">
		<b>{{ TITLES[kind] }}</b>
		<button class="_button" :class="$style.close" aria-label="閉じる" @click="emit('close')"><i class="ti ti-x"></i></button>
	</div>

	<template v-if="kind === 'dice'">
		<div :class="$style.row"><span :class="$style.rowLabel">個数</span><div :class="$style.seg"><button v-for="n in [1, 2, 3]" :key="n" class="_button" :class="[$style.segItem, { [$style.active]: count === n }]" @click="count = n">{{ n }}</button></div></div>
		<div :class="$style.row"><span :class="$style.rowLabel">面の数</span><div :class="$style.seg"><button v-for="n in [6, 20, 100]" :key="n" class="_button" :class="[$style.segItem, { [$style.active]: faces === n }]" @click="faces = n">{{ n }}</button></div></div>
		<button class="_button" :class="$style.submit" @click="emit('send', { kind: 'dice', count, faces })">振る</button>
	</template>

	<template v-else-if="kind === 'janken'">
		<div :class="$style.note">全員が出すか、30秒たつと結果が出ます</div>
		<button class="_button" :class="$style.submit" @click="emit('send', { kind: 'janken' })">じゃんけんを始める</button>
	</template>

	<template v-else>
		<input v-if="kind === 'poll'" v-model="question" :class="$style.input" maxlength="100" placeholder="質問">
		<input v-for="(_, i) in items" :key="i" v-model="items[i]" :class="$style.input" :maxlength="kind === 'poll' ? 50 : 30" :placeholder="kind === 'poll' ? '選択肢' : '項目'">
		<button v-if="items.length < (kind === 'poll' ? 6 : 12)" class="_button" :class="$style.add" @click="items.push('')">＋ {{ kind === 'poll' ? '選択肢' : '項目' }}を追加</button>
		<div v-if="kind === 'poll'" :class="$style.row"><span :class="$style.rowLabel">締め切り</span><div :class="$style.seg"><button v-for="d in DURATIONS" :key="d.value" class="_button" :class="[$style.segItem, { [$style.active]: duration === d.value }]" @click="duration = d.value">{{ d.label }}</button></div></div>
		<button class="_button" :class="$style.submit" :disabled="!ready" @click="submit">{{ kind === 'poll' ? '作成して送る' : '回す' }}</button>
	</template>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';

const TITLES = { dice: 'サイコロ', janken: 'じゃんけん', roulette: 'ルーレット', poll: 'アンケート' } as const;
const DURATIONS = [{ value: '1h', label: '1時間' }, { value: '1d', label: '1日' }, { value: 'none', label: 'なし' }] as const;

const props = defineProps<{
	kind: 'dice' | 'janken' | 'roulette' | 'poll';
}>();

const emit = defineEmits<{
	(ev: 'send', v: Record<string, unknown>): void;
	(ev: 'close'): void;
}>();

const count = ref(2);
const faces = ref(6);
const question = ref('');
const items = ref(['', '']);
const duration = ref<'1h' | '1d' | 'none'>('1d');

const filled = computed(() => items.value.map(x => x.trim()).filter(x => x !== ''));
const ready = computed(() => filled.value.length >= 2 && (props.kind !== 'poll' || question.value.trim() !== ''));

function submit() {
	if (props.kind === 'poll') {
		emit('send', { kind: 'poll', question: question.value.trim(), options: filled.value, duration: duration.value });
	} else {
		emit('send', { kind: 'roulette', items: filled.value });
	}
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 8px;
	max-height: 55dvh;
	overflow-y: auto;
	padding: 8px 16px 12px;
}

.head {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.close {
	width: 44px;
	height: 44px;
}

.row {
	display: flex;
	align-items: center;
	gap: 10px;
}

.rowLabel {
	width: 64px;
	flex: none;
	font-size: 12px;
}

.seg {
	display: flex;
	flex: 1;
	padding: 3px;
	border-radius: 10px;
	background: var(--MI_THEME-buttonBg);
}

.segItem {
	flex: 1;
	height: 40px;
	border-radius: 8px;
	text-align: center;
}

.active {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.input {
	flex: none;
	height: 44px;
	padding: 0 12px;
	border: solid 1px var(--MI_THEME-divider);
	border-radius: 10px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	font-size: 16px;
}

.add {
	height: 40px;
	font-size: 13px;
	color: var(--MI_THEME-accent);
}

.note {
	font-size: 12px;
	opacity: 0.7;
}

.submit {
	flex: none;
	height: 44px;
	border-radius: 999px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-weight: bold;
	text-align: center;

	&:disabled {
		opacity: 0.5;
	}
}
</style>
