/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatRoomIcon1798900000000 {
    name = 'ChatRoomIcon1798900000000'

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_room" ADD "iconId" character varying(32)`);
        await queryRunner.query(`CREATE INDEX "IDX_b82a401d0a64a11d112677a401" ON "chat_room" ("iconId") `);
        await queryRunner.query(`ALTER TABLE "chat_room" ADD CONSTRAINT "FK_b82a401d0a64a11d112677a401c" FOREIGN KEY ("iconId") REFERENCES "drive_file"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_room" DROP CONSTRAINT "FK_b82a401d0a64a11d112677a401c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b82a401d0a64a11d112677a401"`);
        await queryRunner.query(`ALTER TABLE "chat_room" DROP COLUMN "iconId"`);
    }
}
