/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type PageHeaderItem = {
	text?: string;
	icon: string;
	highlighted?: boolean;
	danger?: boolean;
	/** アイコンの代わりに小さな丸い札(点と短い文字)を出す。text は読み上げ名になる */
	label?: { value: string; active: boolean };
	handler: (ev: PointerEvent) => void;
};
