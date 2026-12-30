/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type PageHeaderItem = {
	text?: string;
	icon: string;
	highlighted?: boolean;
	danger?: boolean;
	/** アイコンの代わりに数と短い見出しを出す。text は読み上げ名になる */
	label?: { value: string; caption: string };
	handler: (ev: PointerEvent) => void;
};
