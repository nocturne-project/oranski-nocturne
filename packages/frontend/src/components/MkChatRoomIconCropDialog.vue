<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" @click="cancel()" @esc="cancel()" @closed="emit('closed')">
	<div :class="$style.root">
		<header :class="$style.header">
			<button type="button" class="_button" :class="$style.cancel" @click="cancel()">{{ i18n.ts.cancel }}</button>
			<MkButton primary rounded :disabled="natural == null" :class="$style.ok" @click="ok()">{{ i18n.ts._chat.decideRoomIcon }}</MkButton>
		</header>
		<div
			ref="stageEl"
			:class="$style.stage"
			@pointerdown="onPointerDown"
			@pointermove="onPointerMove"
			@pointerup="onPointerUp"
			@pointercancel="onPointerUp"
		>
			<img ref="imgEl" :src="imgUrl" :class="$style.image" :style="imageStyle" alt="" draggable="false" @load="onLoad" @error="onError()">
			<div :class="$style.frame" :style="{ width: `${FRAME}px`, height: `${FRAME}px` }"></div>
		</div>
		<input v-model.number="zoom" type="range" min="1" max="4" step="0.01" :class="$style.range" :aria-label="i18n.ts._chat.roomIconSize">
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = defineProps<{
	file: File;
}>();

const emit = defineEmits<{
	(ev: 'ok', cropped: Blob): void;
	(ev: 'closed'): void;
}>();

// 画面上の切り抜き枠の直径と、書き出す画像の一辺
// 狭い端末(幅 320px)でも表示域からはみ出さない大きさにする
const FRAME = Math.min(280, window.innerWidth - 56);
const OUTPUT = 512;

const imgUrl = URL.createObjectURL(props.file);
const modal = useTemplateRef('modal');
const imgEl = useTemplateRef('imgEl');

const natural = ref<{ width: number; height: number } | null>(null);
const zoom = ref(1);
const offset = ref({ x: 0, y: 0 });

// zoom = 1 で短い辺が枠にちょうど収まる
const scale = computed(() => natural.value == null ? 1 : FRAME / Math.min(natural.value.width, natural.value.height) * zoom.value);

const imageStyle = computed(() => natural.value == null ? { visibility: 'hidden' as const } : {
	width: `${natural.value.width * scale.value}px`,
	height: `${natural.value.height * scale.value}px`,
	transform: `translate(-50%, -50%) translate(${offset.value.x}px, ${offset.value.y}px)`,
});

// 枠の中に余白ができない範囲に収める
function clamp(x: number, y: number) {
	if (natural.value == null) return { x: 0, y: 0 };
	const maxX = (natural.value.width * scale.value - FRAME) / 2;
	const maxY = (natural.value.height * scale.value - FRAME) / 2;
	return {
		x: Math.min(maxX, Math.max(-maxX, x)),
		y: Math.min(maxY, Math.max(-maxY, y)),
	};
}

// 枠の中心に見えている場所を保ったまま拡大する
watch(zoom, (z, prev) => {
	offset.value = clamp(offset.value.x * z / prev, offset.value.y * z / prev);
});

function onLoad() {
	natural.value = { width: imgEl.value!.naturalWidth, height: imgEl.value!.naturalHeight };
}

let drag: { pointerId: number; x: number; y: number } | null = null;

function onPointerDown(ev: PointerEvent) {
	drag = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY };
	(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
}

function onPointerMove(ev: PointerEvent) {
	if (drag == null || drag.pointerId !== ev.pointerId) return;
	offset.value = clamp(offset.value.x + ev.clientX - drag.x, offset.value.y + ev.clientY - drag.y);
	drag = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY };
}

function onPointerUp() {
	drag = null;
}

function ok() {
	if (natural.value == null || imgEl.value == null) return;
	const size = FRAME / scale.value;
	const canvas = window.document.createElement('canvas');
	canvas.width = OUTPUT;
	canvas.height = OUTPUT;
	canvas.getContext('2d')!.drawImage(
		imgEl.value,
		natural.value.width / 2 - offset.value.x / scale.value - size / 2,
		natural.value.height / 2 - offset.value.y / scale.value - size / 2,
		size, size,
		0, 0, OUTPUT, OUTPUT,
	);
	canvas.toBlob(blob => {
		if (blob == null) return;
		emit('ok', blob);
		modal.value?.close();
	}, 'image/png');
}

function onError() {
	os.alert({ type: 'error', text: i18n.ts.somethingHappened });
	cancel();
}

function cancel() {
	modal.value?.close();
}

onUnmounted(() => {
	URL.revokeObjectURL(imgUrl);
});
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 16px;
	width: min(100vw - 32px, 390px);
	margin: auto;
	padding: 8px 8px 20px;
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
	-webkit-user-select: none;
	user-select: none;
}

.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.cancel {
	min-height: 44px;
	padding: 0 12px;
}

.ok {
	min-height: 44px;
	padding-inline: 32px;
}

.stage {
	position: relative;
	height: 320px;
	overflow: clip;
	background: #000;
	touch-action: none;
	cursor: move;
}

.image {
	position: absolute;
	top: 50%;
	left: 50%;
	max-width: none;
	pointer-events: none;
}

.frame {
	position: absolute;
	top: 50%;
	left: 50%;
	transform: translate(-50%, -50%);
	border: solid 2px #fff;
	box-sizing: border-box;
	border-radius: 100%;
	box-shadow: 0 0 0 200vmax rgba(0, 0, 0, 0.6);
	pointer-events: none;
}

.range {
	width: 100%;
	min-height: 44px;
	accent-color: var(--MI_THEME-accent);
}
</style>
