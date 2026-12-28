<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="drawer" @click="modal?.close()" @esc="modal?.close()" @closed="emit('closed')">
	<div :class="$style.root" data-toolbar-add>
		<div :class="$style.handle"></div>
		<div :class="$style.header">
			<span>項目を追加</span>
			<button class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="modal?.close()"><i class="ti ti-x"></i></button>
		</div>
		<div :class="$style.grid">
			<button v-for="id in ids" :key="id" class="_button" :class="$style.item" :data-add-item="id" @click="choose(id)">
				<i :class="[$style.icon, bottomToolbarItemInfo(id).icon]"></i>
				<span :class="$style.name">{{ bottomToolbarItemInfo(id).title }}</span>
			</button>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import { i18n } from '@/i18n.js';
import { bottomToolbarItemInfo } from '@/utility/bottom-toolbar.js';

defineProps<{
	ids: string[];
}>();

const emit = defineEmits<{
	(ev: 'chosen', id: string): void;
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');

function choose(id: string) {
	emit('chosen', id);
	modal.value?.close();
}
</script>

<style lang="scss" module>
.root {
	box-sizing: border-box;
	width: 100%;
	max-width: 500px;
	max-height: 70dvh;
	margin: auto;
	overflow: auto;
	overscroll-behavior: contain;
	padding: 8px 12px calc(16px + env(safe-area-inset-bottom, 0px));
	border-radius: 24px 24px 0 0;
	background: var(--MI_THEME-popup);
	color: var(--MI_THEME-fg);
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;
}

.handle {
	width: 36px;
	height: 4px;
	margin: 0 auto 4px;
	border-radius: 2px;
	background: var(--MI_THEME-divider);
}

.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding-left: 4px;
	font-weight: bold;
}

.close {
	width: 44px;
	height: 44px;
}

.grid {
	display: grid;
	grid-template-columns: repeat(4, 1fr);
	gap: 4px;
}

.item {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-width: 0;
	min-height: 72px;
	border-radius: 12px;
	text-align: center;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
	}
}

.icon {
	font-size: 20px;
}

.name {
	font-size: 10.5px;
	line-height: 1.3;
}
</style>
