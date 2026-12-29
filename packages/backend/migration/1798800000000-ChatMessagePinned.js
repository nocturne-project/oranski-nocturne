/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatMessagePinned1798800000000 {
    name = 'ChatMessagePinned1798800000000'

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_message" ADD "isPinned" boolean NOT NULL DEFAULT false`);
        // 1 グループ 1 件だった今のピンを引き継ぐ。chat_room.pinnedMessageId の列は消さずに残す
        await queryRunner.query(`UPDATE "chat_message" AS m SET "isPinned" = true FROM "chat_room" AS r WHERE m."id" = r."pinnedMessageId" AND m."toRoomId" = r."id"`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_message" DROP COLUMN "isPinned"`);
    }
}
