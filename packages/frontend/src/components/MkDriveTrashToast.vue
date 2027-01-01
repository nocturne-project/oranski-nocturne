<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_active : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_active : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_from : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_from : ''"
	appear @afterLeave="emit('closed')"
>
	<div v-if="showing" :class="$style.root" :style="{ zIndex }" role="status">
		<span>{{ message }}</span>
		<MkA v-if="withLink" :class="$style.link" to="/my/drive/trash" @click="showing = false">{{ i18n.ts._driveTrash.openTrash }}</MkA>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	message: string;
	withLink?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const zIndex = os.claimZIndex('high');
const showing = ref(true);

onMounted(() => {
	window.setTimeout(() => {
		showing.value = false;
	}, props.withLink ? 6000 : 4000);
});
</script>

<style lang="scss" module>
.transition_active {
	transition: opacity 0.3s, transform 0.3s !important;
}
.transition_from {
	opacity: 0;
	transform: translateY(16px);
}

.root {
	position: fixed;
	left: 16px;
	right: 16px;
	bottom: calc(84px + env(safe-area-inset-bottom, 0px));
	max-width: 420px;
	min-height: 52px;
	margin: 0 auto;
	box-sizing: border-box;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	padding: 4px 8px 4px 16px;
	border-radius: 14px;
	background: var(--MI_THEME-fg);
	color: var(--MI_THEME-bg);
	font-size: 14px;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.link {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-height: 44px;
	padding: 0 8px;
	font-weight: bold;
	color: var(--MI_THEME-bg);
	text-decoration: underline;
}
</style>
