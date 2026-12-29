/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * 再同意していない利用者に止める API かどうか。
 * 止めないものは spec 016 に一覧がある。新しい API は、読み取りでなければ止まる。
 */
const allowed = new Set([
	'i/delete-account',
	'i/revoke-token',
	'i/regenerate-token',
	'i/change-password',
	'i/update-email',
	'miauth/gen-token',
	'auth/accept',
	'notifications/mark-all-as-read',
	'i/read-announcement',
	'chat/read-all',
	'users/report-abuse',
	'blocking/create',
	'blocking/delete',
	'mute/create',
	'mute/delete',
	'renote-mute/create',
	'renote-mute/delete',
	'notes/delete',
	'drive/files/delete',
	'following/delete',
	// 安全の確認(読み取りだが kind が無いので、書かないと止まる)
	'i/apps',
	'i/authorized-apps',
	'i/signin-history',
	// 自分の出したものの削除・取り下げと、相手からの関わりを断つ操作
	'i/webhooks/delete',
	'notes/reactions/delete',
	'notes/drafts/delete',
	'pages/delete',
	'flash/delete',
	'gallery/posts/delete',
	'clips/delete',
	'chat/messages/delete',
	'noq/questions/delete',
	'following/requests/cancel',
	'following/requests/reject',
	'following/invalidate',
]);

const allowedPrefixes = ['admin/', 'terms/', 'i/2fa/', 'i/export-', 'i/registry/', 'sw/'];

export function isBlockedWithoutConsent(
	name: string,
	meta: { kind?: string; requireCredential?: boolean; requireModerator?: boolean; requireAdmin?: boolean },
): boolean {
	if (allowed.has(name) || allowedPrefixes.some(p => name.startsWith(p))) return false;
	if (meta.kind != null) return meta.kind.startsWith('write:');
	return (meta.requireCredential ?? false) || (meta.requireModerator ?? false) || (meta.requireAdmin ?? false);
}
