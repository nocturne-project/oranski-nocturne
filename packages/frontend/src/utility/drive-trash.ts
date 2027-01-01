/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { globalEvents } from '@/events.js';

/** 本人のドライブのファイルを、確認してからゴミ箱へ移す。移したら true */
export async function moveDriveFileToTrash(file: Misskey.entities.DriveFile): Promise<boolean> {
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx._driveTrash.moveConfirm({ name: file.name }),
	});
	if (canceled) return false;

	await os.apiWithDialog('drive/files/delete', {
		fileId: file.id,
	});

	globalEvents.emit('driveFilesDeleted', [file]);
	showDriveTrashToast(i18n.ts._driveTrash.movedToTrash, true);
	return true;
}

export function showDriveTrashToast(message: string, withLink = false): void {
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkDriveTrashToast.vue')), {
		message,
		withLink,
	}, {
		closed: () => dispose(),
	});
}

export function driveTrashDaysLeft(expiresAt: string): number {
	return Math.max(1, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}

/** YYYY/MM/DD H:mm */
export function formatTrashDate(value: string): string {
	const d = new Date(value);
	const pad = (n: number) => n.toString().padStart(2, '0');
	return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${d.getHours()}:${pad(d.getMinutes())}`;
}

/** 確認してから復元する。復元したら true */
export async function restoreDriveTrash(fileIds: string[]): Promise<boolean> {
	const { canceled } = await os.confirm({
		type: 'question',
		title: fileIds.length === 1 ? i18n.ts._driveTrash.restoreTitle : i18n.tsx._driveTrash.restoreManyTitle({ n: fileIds.length }),
		text: i18n.ts._driveTrash.restoreDescription,
	});
	if (canceled) return false;

	await inChunks(fileIds, ids => misskeyApi('drive/trash/restore', { fileIds: ids }));

	globalEvents.emit('driveFilesRestored');
	showDriveTrashToast(i18n.ts._driveTrash.restored);
	return true;
}

/** 確認してから完全に削除する。削除したら true */
export async function purgeDriveTrash(fileIds: string[], singleType?: string): Promise<boolean> {
	const { canceled, result } = await os.actions({
		type: 'warning',
		title: singleType == null ? i18n.tsx._driveTrash.deleteManyTitle({ n: fileIds.length })
		: singleType.startsWith('image/') ? i18n.ts._driveTrash.deleteImageTitle
		: i18n.ts._driveTrash.deleteFileTitle,
		text: i18n.ts._driveTrash.deleteDescription,
		actions: [{
			value: 'cancel',
			text: i18n.ts.cancel,
		}, {
			value: 'delete',
			text: i18n.ts._driveTrash.deletePermanently,
			danger: true,
		}],
	});
	if (canceled || result !== 'delete') return false;

	await inChunks(fileIds, ids => misskeyApi('drive/trash/delete', { fileIds: ids }));

	showDriveTrashToast(i18n.ts._driveTrash.deleted);
	return true;
}

async function inChunks(ids: string[], run: (chunk: string[]) => Promise<unknown>): Promise<void> {
	const done = os.waiting();
	try {
		for (let i = 0; i < ids.length; i += 100) {
			await run(ids.slice(i, i + 100));
		}
	} catch (err) {
		os.alert({ type: 'error', text: i18n.ts.somethingHappened });
		throw err;
	} finally {
		done();
	}
}
