/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatStatus1799200000000 {
    name = 'ChatStatus1799200000000'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "chat_status" ("id" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "text" character varying(30) NOT NULL, "accessKey" character varying(64), "type" character varying(8), "size" integer NOT NULL DEFAULT '0', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_chat_status_id" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_chat_status_userId" ON "chat_status" ("userId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_chat_status_accessKey" ON "chat_status" ("accessKey") `);
        await queryRunner.query(`CREATE INDEX "IDX_chat_status_expiresAt" ON "chat_status" ("expiresAt") `);
        // いま出ている一言を、そのまま 1 件目にする(id は利用者の id を使う。利用者ごとに 1 件なので重ならない)
        await queryRunner.query(`INSERT INTO "chat_status" ("id", "userId", "text", "expiresAt") SELECT "userId", "userId", "statusText", "statusExpiresAt" FROM "chat_profile" WHERE "statusExpiresAt" > now() AND "statusText" <> ''`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "chat_status"`);
    }
}
