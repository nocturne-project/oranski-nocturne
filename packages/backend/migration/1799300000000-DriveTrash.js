/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// ドライブのゴミ箱。表の追加と、drive_file の NULL 可の列 1 つだけ(表の書き直しは起きない)。
// 列の追加は一瞬だけ drive_file を排他ロックするので、lock_timeout を付ける
export class DriveTrash1799200000000 {
	name = 'DriveTrash1799200000000';

	async up(queryRunner) {
		await queryRunner.query('CREATE TABLE "drive_file_trash" ("id" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "deletedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "size" integer NOT NULL, "accessKey" character varying(256) NOT NULL, "thumbnailAccessKey" character varying(256), "webpublicAccessKey" character varying(256), "data" jsonb NOT NULL, "refs" jsonb NOT NULL, CONSTRAINT "PK_drive_file_trash_id" PRIMARY KEY ("id"))');
		await queryRunner.query('CREATE INDEX "IDX_drive_file_trash_userId" ON "drive_file_trash" ("userId")');
		await queryRunner.query('CREATE INDEX "IDX_drive_file_trash_deletedAt" ON "drive_file_trash" ("deletedAt")');
		await queryRunner.query('CREATE UNIQUE INDEX "IDX_drive_file_trash_accessKey" ON "drive_file_trash" ("accessKey")');
		await queryRunner.query('CREATE UNIQUE INDEX "IDX_drive_file_trash_thumbnailAccessKey" ON "drive_file_trash" ("thumbnailAccessKey")');
		await queryRunner.query('CREATE UNIQUE INDEX "IDX_drive_file_trash_webpublicAccessKey" ON "drive_file_trash" ("webpublicAccessKey")');
		await queryRunner.query('SET LOCAL lock_timeout = \'3s\'');
		await queryRunner.query('ALTER TABLE "drive_file" ADD "restoredAt" TIMESTAMP WITH TIME ZONE');
		await queryRunner.query('SET LOCAL lock_timeout TO DEFAULT');
	}

	async down(queryRunner) {
		await queryRunner.query('SET LOCAL lock_timeout = \'3s\'');
		await queryRunner.query('ALTER TABLE "drive_file" DROP COLUMN "restoredAt"');
		await queryRunner.query('SET LOCAL lock_timeout TO DEFAULT');
		await queryRunner.query('DROP TABLE "drive_file_trash"');
	}
}
