/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import type { Ref } from 'vue';

// 角のボタンを出しているメディアは、画面全体で 1 つだけ
const armed = shallowRef<symbol | null>(null);

/**
 * タッチ端末では角のボタンを最初は出さず、1 タップ目で出す(2 タップ目で拡大)。
 * マウスの端末や enabled が false のときは、いつも出す。
 */
export function useMediaCorners(root: Readonly<Ref<HTMLElement | null>>, enabled: () => boolean) {
	const coarse = ref(window.matchMedia?.('(pointer: coarse)').matches ?? false);
	const id = Symbol();
	let observer: IntersectionObserver | null = null;

	const shown = computed(() => !coarse.value || !enabled() || armed.value === id);

	function disarm() {
		if (armed.value === id) armed.value = null;
	}

	function arm() {
		armed.value = id;
	}

	// 画面の外に出たら、また隠す
	watch(() => armed.value === id, (on) => {
		observer?.disconnect();
		observer = null;
		if (!on || root.value == null) return;
		observer = new IntersectionObserver(entries => {
			if (entries.at(-1)?.isIntersecting === false) disarm();
		});
		observer.observe(root.value);
	});

	onUnmounted(() => {
		observer?.disconnect();
		disarm();
	});

	return { shown, arm, disarm };
}
