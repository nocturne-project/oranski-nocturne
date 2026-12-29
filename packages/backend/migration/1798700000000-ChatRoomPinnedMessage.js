/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ChatRoomPinnedMessage1798700000000 {
    name = 'ChatRoomPinnedMessage1798700000000'

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_room" ADD "pinnedMessageId" character varying(32)`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "chat_room" DROP COLUMN "pinnedMessageId"`);
    }
}
