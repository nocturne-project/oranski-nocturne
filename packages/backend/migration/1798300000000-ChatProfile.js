/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatProfile1798300000000 {
    name = 'ChatProfile1798300000000'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "chat_profile" ("userId" character varying(32) NOT NULL, "name" character varying(64), "bio" character varying(512) NOT NULL DEFAULT '', "coverFileId" character varying(32), "statusText" character varying(30) NOT NULL DEFAULT '', "statusExpiresAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_chat_profile_userId" PRIMARY KEY ("userId"))`);
        await queryRunner.query(`ALTER TABLE "chat_profile" ADD CONSTRAINT "FK_chat_profile_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chat_profile" ADD CONSTRAINT "FK_chat_profile_coverFileId" FOREIGN KEY ("coverFileId") REFERENCES "drive_file"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "chat_profile"`);
    }
}
