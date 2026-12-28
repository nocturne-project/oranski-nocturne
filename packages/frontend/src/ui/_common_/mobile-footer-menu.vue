<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" data-mobile-footer :class="$style.root" :style="{ gridTemplateColumns: `repeat(${items.length + 1}, 1fr)` }">
	<button v-for="id in items" :key="id" :class="$style.item" class="_button" :data-toolbar-item="id" :aria-label="bottomToolbarItemInfo(id).title" @click="open(id)">
		<div :class="$style.itemInner">
			<i :class="[$style.itemIcon, bottomToolbarItemInfo(id).icon]"></i>
			<span v-if="id === 'notifications' && $i?.hasUnreadNotification" :class="$style.itemIndicator" class="_blink">
				<span class="_indicateCounter" :class="$style.itemIndicateValueIcon">{{ $i.unreadNotificationsCount > 99 ? '99+' : $i.unreadNotificationsCount }}</span>
			</span>
			<span v-else-if="indicated(id)" :class="$style.itemIndicator" class="_blink"><i class="_indicatorCircle"></i></span>
		</div>
	</button>

	<button :class="[$style.item, $style.post]" class="_button" :aria-label="i18n.ts.note" @click="os.post()">
		<div :class="$style.itemInner">
			<i :class="$style.itemIcon" class="ti ti-pencil"></i>
		</div>
	</button>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef, watch } from 'vue';
import { $i } from '@/i.js';
import * as os from '@/os.js';
import { navbarItemDef } from '@/navbar.js';
import { store } from '@/store.js';
import { i18n } from '@/i18n.js';
import { bottomToolbarItemInfo, isBottomToolbarItemAvailable, normalizeBottomToolbar, openBottomToolbarPage } from '@/utility/bottom-toolbar.js';

const items = computed(() => normalizeBottomToolbar(store.r.bottomToolbar.value, store.def.bottomToolbar.default).filter(isBottomToolbarItemAvailable));

const drawerMenuShowing = defineModel<boolean>('drawerMenuShowing');
const widgetsShowing = defineModel<boolean>('widgetsShowing');

const rootEl = useTemplateRef('rootEl');

function open(id: string) {
	if (id === 'menu') drawerMenuShowing.value = true;
	else if (id === 'widgets') widgetsShowing.value = true;
	else openBottomToolbarPage(id);
}

function indicated(id: string): boolean {
	if (id === 'menu') return menuIndicated.value;
	return !!navbarItemDef[id]?.indicated;
}

const menuIndicated = computed(() => {
	for (const def in navbarItemDef) {
		if (def === 'notifications' && items.value.includes('notifications')) continue; // 通知は下にボタンとして表示されてるから
		if (navbarItemDef[def].indicated) return true;
	}
	return false;
});

const rootElHeight = ref(0);

watch(rootEl, () => {
	if (rootEl.value) {
		rootElHeight.value = rootEl.value.offsetHeight;
		window.document.body.style.setProperty('--MI-minBottomSpacing', 'var(--MI-minBottomSpacingMobile)');
	} else {
		rootElHeight.value = 0;
		window.document.body.style.setProperty('--MI-minBottomSpacing', '0px');
	}
}, {
	immediate: true,
});
</script>

<style lang="scss" module>
.root {
	position: relative;
	z-index: 1;
	padding-bottom: env(safe-area-inset-bottom, 0px);
	display: grid;
	width: 100%;
	box-sizing: border-box;
	background: var(--MI_THEME-navBg);
	color: var(--MI_THEME-navFg);
	border-top: solid 0.5px var(--MI_THEME-divider);
}

// キーボード表示中(トークの入力中)は出さない。ほかの画面でキーボードに隠れるのと同じ見え方にする
:global(html.keyboard-open) .root {
	display: none;
}

// 文字の入力中(キーボードか補助バーが出ている)は、ホームインジケーター分の余白は要らない。
// ほかの画面では、iOS が画面をずらすと補助バーのすぐ上にこのバーが見える
@media (pointer: coarse) {
	:global(html:not(.keyboard-dismissed):has(textarea:focus, input:not([type='checkbox'], [type='radio'], [type='range'], [type='file'], [type='button'], [type='submit'], [type='color']):focus)) .root {
		padding-bottom: 0;
	}
}

.item {
	padding: 12px 0;
	-webkit-user-select: none;
	user-select: none;
	-webkit-touch-callout: none;

	&:first-child {
		padding-left: 12px;
	}

	&:last-child {
		padding-right: 12px;
	}

	&.post {
		.itemInner {
			background: linear-gradient(90deg, var(--MI_THEME-buttonGradateA), var(--MI_THEME-buttonGradateB));
			color: var(--MI_THEME-fgOnAccent);

			&:hover {
				background: linear-gradient(90deg, hsl(from var(--MI_THEME-accent) h s calc(l + 5)), hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
			}

			&:active {
				background: linear-gradient(90deg, hsl(from var(--MI_THEME-accent) h s calc(l + 5)), hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
			}
		}
	}
}

.itemInner {
	position: relative;
	padding: 0;
	aspect-ratio: 1;
	width: 100%;
	max-width: 42px;
	margin: auto;
	align-content: center;
	border-radius: 100%;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
	}

	&:active {
		background: var(--MI_THEME-panelHighlight);
	}
}

.itemIcon {
	font-size: 15px;
}

.itemIndicator {
	position: absolute;
	bottom: -4px;
	left: 0;
	right: 0;
	color: var(--MI_THEME-indicator);
	font-size: 10px;
	pointer-events: none;

	&:has(.itemIndicateValueIcon) {
		animation: none;
		font-size: 8px;
	}
}
</style>
