/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import { misskeyApi, termsConsentHook } from '@/utility/misskey-api.js';
import { popup } from '@/os.js';

let open = false;

/** 同意していない版があれば、再同意の画面を出す。出したら true */
export async function checkTermsConsent(): Promise<boolean> {
	if (open) return true;
	const status = await misskeyApi('terms/status');
	if (status.pendingVersion == null) return false;
	if (open) return true;
	open = true;
	const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkTermsConsent.vue')), {
		status,
	}, {
		closed: () => {
			open = false;
			dispose();
		},
	});
	return true;
}

const RECHECK_INTERVAL = 1000 * 60 * 5;
const RECHECK_MIN_GAP = 1000 * 60;

/** 画面を開いたままでも、新しい版が出たら再同意の画面を出す */
export function watchTermsConsent(): void {
	let lastChecked = Date.now();

	function recheck() {
		if (window.document.visibilityState !== 'visible' || Date.now() - lastChecked < RECHECK_MIN_GAP) return;
		lastChecked = Date.now();
		// 通信できないときは次の機会に確かめる
		checkTermsConsent().catch(() => {});
	}

	termsConsentHook.onRequired = () => {
		checkTermsConsent().catch(() => {});
	};
	window.document.addEventListener('visibilitychange', recheck);
	window.setInterval(recheck, RECHECK_INTERVAL);
}

/** 日時は YYYY/MM/DD H:mm(端末の時間帯) */
export function termsDate(iso: string): string {
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${d.getHours()}:${pad(d.getMinutes())}`;
}

export function termsSummaryLines(summary: string): string[] {
	return summary.split('\n').map(x => x.replace(/^[-・]\s*/, '').trim()).filter(x => x !== '');
}
