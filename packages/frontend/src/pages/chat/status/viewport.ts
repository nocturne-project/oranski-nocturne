/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onMounted, onUnmounted, ref } from 'vue';

/** キーボードが開いても、画面の見えている範囲に収めるための位置と高さ */
export function useVisibleViewport() {
	const style = ref<{ top: string; height: string }>({ top: '0px', height: '100%' });
	const measure = () => {
		const vv = window.visualViewport;
		if (vv == null) return;
		style.value = { top: `${vv.offsetTop}px`, height: `${vv.height}px` };
	};
	let timer: number;
	onMounted(() => {
		window.visualViewport?.addEventListener('resize', measure);
		window.visualViewport?.addEventListener('scroll', measure);
		// iOS は変化の通知が来ないことがある
		timer = window.setInterval(measure, 250);
		measure();
	});
	onUnmounted(() => {
		window.visualViewport?.removeEventListener('resize', measure);
		window.visualViewport?.removeEventListener('scroll', measure);
		window.clearInterval(timer);
		window.scrollTo(window.scrollX, window.scrollY);
	});
	return style;
}
