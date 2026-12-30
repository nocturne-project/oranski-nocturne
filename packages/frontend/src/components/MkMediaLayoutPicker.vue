<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 添付の並べ方を選ぶ画面。上に実際の添付で見本を出す -->
<template>
<MkModalWindow
	ref="dialog"
	:width="400"
	:height="600"
	:withOkButton="true"
	@close="dialog?.close()"
	@ok="ok"
	@closed="emit('closed')"
	@esc="dialog?.close()"
>
	<template #header>{{ i18n.tsx._mediaLayout.buttonLabel({ name: nameOf(selected) }) }}</template>

	<div :class="$style.root">
		<div :class="$style.preview">
			<MkMediaList :key="selected ?? 'default'" :mediaList="files" :layout="selected"/>
		</div>
		<div :class="$style.options" role="group" :aria-label="i18n.ts._mediaLayout.choose">
			<button
				v-for="option in options"
				:key="option.value ?? 'default'"
				type="button"
				class="_button"
				:class="[$style.option, { [$style.selected]: selected === option.value }]"
				:aria-pressed="selected === option.value"
				:disabled="option.disabled"
				:data-media-layout-option="option.value ?? 'default'"
				@click="selected = option.value"
			>
				<i :class="option.icon"></i>
				<span>{{ nameOf(option.value) }}</span>
				<small v-if="option.disabled">{{ i18n.ts._mediaLayout.compareOnlyTwo }}</small>
			</button>
		</div>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import type { MediaLayout } from '@/utility/media-layout.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkMediaList from '@/components/MkMediaList.vue';
import { availableMediaLayouts, effectiveMediaLayout } from '@/utility/media-layout.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	files: Misskey.entities.DriveFile[];
	current: MediaLayout | null;
}>();

const emit = defineEmits<{
	(ev: 'done', layout: MediaLayout | null): void;
	(ev: 'closed'): void;
}>();

const dialog = useTemplateRef('dialog');
const selected = ref<MediaLayout | null>(effectiveMediaLayout(props.current, props.files));

const icons: Record<MediaLayout, string> = {
	hero: 'ti ti-layout-board',
	swipe: 'ti ti-carousel-horizontal',
	tanzaku: 'ti ti-layout-columns',
	stack: 'ti ti-stack-2',
	scatter: 'ti ti-cards',
	tate: 'ti ti-layout-rows',
	compare: 'ti ti-arrows-left-right',
	playlist: 'ti ti-playlist',
	cover: 'ti ti-disc',
};

const options = computed(() => {
	const available = availableMediaLayouts(props.files);
	const list = [
		{ value: null as MediaLayout | null, icon: 'ti ti-layout-grid', disabled: false },
		...available.map(value => ({ value: value as MediaLayout | null, icon: icons[value], disabled: false })),
	];
	// 見くらべは枚数が合わないときも、使える条件と一緒に見せる
	if (!available.includes('compare') && available.includes('hero')) {
		list.push({ value: 'compare', icon: icons.compare, disabled: true });
	}
	return list;
});

function nameOf(layout: MediaLayout | null): string {
	return layout == null ? i18n.ts._mediaLayout.default : i18n.ts._mediaLayout[layout];
}

function ok() {
	emit('done', selected.value);
	dialog.value?.close();
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	height: 100%;
}

.preview {
	flex: 1;
	min-height: 180px;
	overflow-y: auto;
	padding: 12px 16px;
}

.options {
	flex-shrink: 0;
	display: grid;
	grid-template-columns: repeat(4, 1fr);
	gap: 6px;
	padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
	border-top: solid 0.5px var(--MI_THEME-divider);
	max-height: 45dvh;
	overflow-y: auto;
}

.option {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4px;
	min-height: 64px;
	padding: 4px 2px;
	border: solid 2px transparent;
	border-radius: 12px;
	background: var(--MI_THEME-buttonBg);
	font-size: 12px;
	text-align: center;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;

	> i {
		font-size: 18px;
	}

	> small {
		font-size: 10px;
		opacity: 0.7;
	}

	&:disabled {
		opacity: 0.5;
	}
}

.selected {
	border-color: var(--MI_THEME-accent);
}
</style>
