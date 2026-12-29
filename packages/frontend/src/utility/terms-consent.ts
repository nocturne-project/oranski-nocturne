/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import { misskeyApi } from '@/utility/misskey-api.js';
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

/** 日時は YYYY/MM/DD H:mm(端末の時間帯) */
export function termsDate(iso: string): string {
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${d.getHours()}:${pad(d.getMinutes())}`;
}

export function termsSummaryLines(summary: string): string[] {
	return summary.split('\n').map(x => x.replace(/^[-・]\s*/, '').trim()).filter(x => x !== '');
}
