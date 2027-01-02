/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatStatusInteraction1799400000000 {
    name = 'ChatStatusInteraction1799400000000'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "chat_status_reaction" ("statusId" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "reaction" character varying(260) NOT NULL, CONSTRAINT "PK_chat_status_reaction" PRIMARY KEY ("statusId", "userId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_chat_status_reaction_userId" ON "chat_status_reaction" ("userId") `);
        await queryRunner.query(`CREATE TABLE "chat_status_comment" ("messageId" character varying(32) NOT NULL, "statusId" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, CONSTRAINT "PK_chat_status_comment_messageId" PRIMARY KEY ("messageId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_chat_status_comment_statusId" ON "chat_status_comment" ("statusId") `);
        await queryRunner.query(`CREATE INDEX "IDX_chat_status_comment_userId" ON "chat_status_comment" ("userId") `);
        await queryRunner.query(`ALTER TABLE "chat_status_reaction" ADD CONSTRAINT "FK_chat_status_reaction_statusId" FOREIGN KEY ("statusId") REFERENCES "chat_status"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chat_status_reaction" ADD CONSTRAINT "FK_chat_status_reaction_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chat_status_comment" ADD CONSTRAINT "FK_chat_status_comment_messageId" FOREIGN KEY ("messageId") REFERENCES "chat_message"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chat_status_comment" ADD CONSTRAINT "FK_chat_status_comment_statusId" FOREIGN KEY ("statusId") REFERENCES "chat_status"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chat_status_comment" ADD CONSTRAINT "FK_chat_status_comment_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "chat_status_comment"`);
        await queryRunner.query(`DROP TABLE "chat_status_reaction"`);
    }
}
