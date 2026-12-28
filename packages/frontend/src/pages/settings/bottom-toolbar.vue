<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_m" :class="$style.root">
	<div :class="$style.preview" data-toolbar-preview>
		<div :class="$style.previewHead">
			<span>{{ i18n.ts.preview }}</span>
			<span data-toolbar-count>{{ items.length }} / {{ BOTTOM_TOOLBAR_MAX }}</span>
		</div>
		<div :class="$style.previewBar">
			<i v-for="id in items" :key="id" :class="[$style.previewItem, bottomToolbarItemInfo(id).icon]" :data-preview-item="id"></i>
			<span :class="$style.previewPost"><i class="ti ti-pencil"></i></span>
		</div>
	</div>

	<div ref="listEl" :class="$style.list">
		<div v-for="id in items" :key="id" :class="[$style.row, { [$style.dragging]: dragging === id }]" :data-toolbar-row="id">
			<button class="_button" :class="$style.handle" aria-label="並び替え" @pointerdown="startDrag($event, id)" @keydown.up.prevent="moveByKey($event, id, -1)" @keydown.down.prevent="moveByKey($event, id, 1)"><i class="ti ti-grip-vertical"></i></button>
			<i class="ti-fw" :class="[$style.icon, bottomToolbarItemInfo(id).icon]"></i>
			<span :class="$style.name">{{ bottomToolbarItemInfo(id).title }}</span>
			<span v-if="id === 'menu'" :class="$style.lock" role="img" aria-label="外せません"><i class="ti ti-lock"></i></span>
			<button v-else class="_button" :class="$style.remove" aria-label="外す" @click="remove(id)"><i class="ti ti-x"></i></button>
		</div>
	</div>

	<button class="_button" :class="$style.add" :disabled="items.length >= BOTTOM_TOOLBAR_MAX" @click="add"><i class="ti ti-plus"></i> {{ i18n.ts.addItem }}</button>

	<div :class="$style.buttons">
		<MkButton primary rounded :class="$style.button" data-toolbar-save @click="save">{{ saved ? '保存しました' : i18n.ts.save }}</MkButton>
		<MkButton rounded :class="$style.button" data-toolbar-reset @click="reset">初期状態に戻す</MkButton>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onUnmounted, ref, useTemplateRef } from 'vue';
import XAdd from './bottom-toolbar.add.vue';
import MkButton from '@/components/MkButton.vue';
import * as os from '@/os.js';
import { store } from '@/store.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { BOTTOM_TOOLBAR_MAX, bottomToolbarCandidates, bottomToolbarItemInfo, isBottomToolbarItemAvailable, normalizeBottomToolbar } from '@/utility/bottom-toolbar.js';

function load(value: unknown) {
	return normalizeBottomToolbar(value, store.def.bottomToolbar.default).filter(isBottomToolbarItemAvailable);
}

// 編集中の値。保存を押すまで実際のツールバーは変えない(保存せずに離れたら捨てる)
const items = ref(load(store.s.bottomToolbar));
const saved = ref(false);
const dragging = ref<string | null>(null);
const listEl = useTemplateRef('listEl');

function change(next: string[]) {
	items.value = next;
	saved.value = false;
}

function moveTo(id: string, to: number) {
	const from = items.value.indexOf(id);
	const index = Math.max(0, Math.min(items.value.length - 1, to));
	if (from === -1 || from === index) return;
	const next = items.value.filter(x => x !== id);
	next.splice(index, 0, id);
	change(next);
}

function moveByKey(ev: KeyboardEvent, id: string, delta: number) {
	const handle = ev.currentTarget as HTMLElement;
	moveTo(id, items.value.indexOf(id) + delta);
	nextTick(() => handle.focus());
}

// タッチでも動くように pointer イベントで並び替える(HTML5 の drag はスマホで効かない)
let endDrag: (() => void) | null = null;

function startDrag(ev: PointerEvent, id: string) {
	if (ev.button !== 0) return;
	ev.preventDefault();
	endDrag?.();
	dragging.value = id;

	const move = (e: PointerEvent) => {
		if (e.pointerId !== ev.pointerId || listEl.value == null) return;
		const rect = listEl.value.getBoundingClientRect();
		moveTo(id, Math.floor((e.clientY - rect.top) / (rect.height / items.value.length)));
	};
	const up = (e: PointerEvent) => {
		if (e.pointerId === ev.pointerId) endDrag?.();
	};
	endDrag = () => {
		window.removeEventListener('pointermove', move);
		window.removeEventListener('pointerup', up);
		window.removeEventListener('pointercancel', up);
		dragging.value = null;
		endDrag = null;
	};
	window.addEventListener('pointermove', move);
	window.addEventListener('pointerup', up);
	window.addEventListener('pointercancel', up);
}

onUnmounted(() => endDrag?.());

function remove(id: string) {
	change(items.value.filter(x => x !== id));
}

function add() {
	const { dispose } = os.popup(XAdd, {
		ids: bottomToolbarCandidates(items.value),
	}, {
		chosen: (id: string) => {
			if (items.value.length < BOTTOM_TOOLBAR_MAX) change([...items.value, id]);
		},
		closed: () => dispose(),
	});
}

async function save() {
	await store.set('bottomToolbar', [...items.value]);
	saved.value = true;
}

function reset() {
	change(load(store.def.bottomToolbar.default));
}

const headerActions = computed(() => []);

const headerTabs = computed(() => []);

definePage(() => ({
	title: '下部ツールバー',
	icon: 'ti ti-layout-bottombar',
}));
</script>

<style lang="scss" module>
.root {
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.preview {
	padding: 12px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
}

.previewHead {
	display: flex;
	justify-content: space-between;
	margin-bottom: 8px;
	font-size: 0.85em;
	opacity: 0.7;
}

.previewBar {
	display: flex;
	align-items: center;
	height: 52px;
	padding: 0 8px;
	border-radius: 14px;
	background: var(--MI_THEME-navBg);
	color: var(--MI_THEME-navFg);
}

.previewItem {
	flex: 1;
	text-align: center;
	font-size: 16px;
}

.previewPost {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: 38px;
	height: 38px;
	margin-left: 8px;
	border-radius: 100%;
	background: linear-gradient(90deg, var(--MI_THEME-buttonGradateA), var(--MI_THEME-buttonGradateB));
	color: var(--MI_THEME-fgOnAccent);
}

.list {
	overflow: clip;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
}

.row {
	display: flex;
	align-items: center;
	gap: 8px;
	height: 50px;
	padding: 0 6px;

	& + .row {
		border-top: solid 0.5px var(--MI_THEME-divider);
		box-sizing: border-box;
	}
}

.dragging {
	background: var(--MI_THEME-accentedBg);
}

.handle,
.remove,
.lock {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: 44px;
	height: 44px;
}

.handle {
	cursor: grab;
	touch-action: none;
	opacity: 0.6;
}

.lock {
	opacity: 0.45;
}

.icon {
	flex-shrink: 0;
}

.name {
	flex: 1;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.add {
	height: 44px;
	border: dashed 1px var(--MI_THEME-divider);
	border-radius: 999px;
	color: var(--MI_THEME-accent);
	text-align: center;

	&:disabled {
		opacity: 0.45;
		cursor: default;
	}
}

.buttons {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 8px;
}

.button {
	min-height: 44px;
}
</style>
