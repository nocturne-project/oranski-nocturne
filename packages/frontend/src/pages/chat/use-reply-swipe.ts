/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, ref } from 'vue';

// 引いて返信(案A)。64px で返信できる状態になり、その先は抵抗がかかって 80px で止まる
export const REPLY_SWIPE_THRESHOLD = 64;
const REPLY_SWIPE_MAX = 80;
const START_DISTANCE = 8;
// 画面の左端から始めた右へのスワイプは「戻る」に残す
const BACK_EDGE = 24;

/** 横に自分で動くもの(コードの欄・動画の操作など)の上では始めない */
function hasOwnHorizontalGesture(target: EventTarget | null, root: EventTarget | null): boolean {
	let el = target instanceof Element ? target : null;
	while (el != null && el !== root) {
		if (el.matches('video, audio, input, textarea')) return true;
		if (el.scrollWidth > el.clientWidth && ['auto', 'scroll'].includes(window.getComputedStyle(el).overflowX)) return true;
		el = el.parentElement;
	}
	return false;
}

export function useReplySwipe(options: { enabled: () => boolean; own: () => boolean; onReply: () => void }) {
	const offset = ref(0);
	const dragging = ref(false);
	const distance = computed(() => Math.abs(offset.value));
	const ready = computed(() => distance.value >= REPLY_SWIPE_THRESHOLD);
	const progress = computed(() => Math.min(1, distance.value / REPLY_SWIPE_THRESHOLD));

	let start: { x: number; y: number; way: -1 | 0 | 1 } | null = null;

	function reset() {
		start = null;
		dragging.value = false;
		offset.value = 0;
	}

	function onTouchStart(ev: TouchEvent) {
		if (!options.enabled() || ev.touches.length !== 1 || hasOwnHorizontalGesture(ev.target, ev.currentTarget)) {
			reset();
			return;
		}
		const touch = ev.touches[0];
		start = { x: touch.clientX, y: touch.clientY, way: 0 };
	}

	function onTouchMove(ev: TouchEvent) {
		if (start == null) return;
		// 止められない動きは、もうスクロールが始まっている
		if (ev.touches.length !== 1 || !ev.cancelable) {
			reset();
			return;
		}
		const touch = ev.touches[0];
		const x = touch.clientX - start.x;
		const y = touch.clientY - start.y;

		if (start.way === 0) {
			if (Math.abs(x) < START_DISTANCE && Math.abs(y) < START_DISTANCE) return;
			// 横の動きが縦より十分大きいときだけ。縦のスクロールは邪魔しない
			if (Math.abs(x) < Math.abs(y) * 1.5) {
				reset();
				return;
			}
			// 自分のメッセージは左だけ、相手のは左右どちらでも
			if (x > 0 && (options.own() || start.x < BACK_EDGE)) {
				reset();
				return;
			}
			start.way = x > 0 ? 1 : -1;
			dragging.value = true;
		}

		// タブの切り替えなど、ほかの横の操作には渡さない
		ev.preventDefault();
		ev.stopPropagation();

		let d = Math.max(0, x * start.way);
		if (d > REPLY_SWIPE_THRESHOLD) d = Math.min(REPLY_SWIPE_MAX, REPLY_SWIPE_THRESHOLD + (d - REPLY_SWIPE_THRESHOLD) / 3);
		offset.value = d * start.way;
	}

	function onTouchEnd(ev: TouchEvent) {
		if (dragging.value) {
			// 引いたあとの指離しで、吹き出しのメニューが開かないようにする
			if (ev.cancelable) ev.preventDefault();
			ev.stopPropagation();
			if (ready.value) options.onReply();
		}
		reset();
	}

	return { offset, dragging, ready, progress, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: reset };
}
