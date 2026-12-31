/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 添付の並べ方の列。NULL 可・既定値なしなので表の書き直しは起きず、索引も作らない。
// ただし一瞬だけ表を排他ロックするので、待たされ続けて後ろの読み書きを止めないように lock_timeout を付ける
// (時間切れなら起動に失敗し、起動し直しでもう一度流れる)
export class NoteMediaLayout1799100000000 {
	name = 'NoteMediaLayout1799100000000';

	async up(queryRunner) {
		await queryRunner.query('SET LOCAL lock_timeout = \'3s\'');
		await queryRunner.query('ALTER TABLE "note" ADD "mediaLayout" character varying(16)');
		await queryRunner.query('ALTER TABLE "note_draft" ADD "mediaLayout" character varying(16)');
		await queryRunner.query('SET LOCAL lock_timeout TO DEFAULT');
	}

	async down(queryRunner) {
		await queryRunner.query('SET LOCAL lock_timeout = \'3s\'');
		await queryRunner.query('ALTER TABLE "note_draft" DROP COLUMN "mediaLayout"');
		await queryRunner.query('ALTER TABLE "note" DROP COLUMN "mediaLayout"');
		await queryRunner.query('SET LOCAL lock_timeout TO DEFAULT');
	}
}
