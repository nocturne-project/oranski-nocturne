/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// /contact の問い合わせフォームの、副作用のない部分。

export const CONTACT_BODY_MAX_LENGTH = 1500;

type ContactFormMeta = {
	contactFormRoomUrl: string | null;
	contactFormSenderUsername: string | null;
};

/**
 * 転送先と投稿アカウント。管理画面で一度も保存していない(null)ときは env の初期値を使う。
 * 管理画面で空にして保存すると空文字になり、転送しない。
 * 値はコードに書かない(公開リポジトリのため)。
 */
export function contactFormForwarding(meta: ContactFormMeta): { roomUrl: string | null; senderUsername: string | null; } {
	return {
		roomUrl: (meta.contactFormRoomUrl ?? process.env.MISSKEY_CONTACT_FORM_ROOM_URL) || null,
		senderUsername: (meta.contactFormSenderUsername ?? process.env.MISSKEY_CONTACT_FORM_SENDER) || null,
	};
}

/** 空白・制御文字・見えない文字(ゼロ幅・ハングルのフィラー・点字の空白など)しか無ければ true */
export function isBlankContactBody(text: string): boolean {
	return text.replace(/[\s\p{C}\p{Z}\p{Default_Ignorable_Code_Point}\u2800]/gu, '') === '';
}

/** チャットルームの URL からルーム ID を取り出す。このサーバーの /chat/room/<id> 以外は null */
export function parseChatRoomUrl(value: string, serverUrl: string): string | null {
	if (!URL.canParse(value)) return null;
	const url = new URL(value);
	if (url.origin !== new URL(serverUrl).origin) return null;
	return url.pathname.match(/^\/chat\/room\/([a-z0-9]+)\/?$/i)?.[1] ?? null;
}

export type ContactContent = {
	body: string;
	email: string | null;
	user: { id: string; username: string; } | null;
};

export function formatContactText(content: ContactContent): string {
	return [
		'【お問い合わせ】',
		content.user ? `ユーザー: @${content.user.username} (ID: ${content.user.id})` : 'ユーザー: ログインなし',
		`返信先メールアドレス: ${content.email ?? '(入力なし)'}`,
		'',
		content.body,
	].join('\n');
}

/**
 * チャットへの投稿用。全体を <plain> で包み、メンション・URL のプレビュー・カスタム絵文字などを解釈させない。
 * 入力に含まれる </plain> で抜け出せないように崩す。
 */
export function toPlainMfm(text: string): string {
	return `<plain>\n${text.replace(/<(\/)plain>/gi, '<$1 plain>')}\n</plain>`;
}
