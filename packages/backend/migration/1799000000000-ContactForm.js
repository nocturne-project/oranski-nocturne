/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class ContactForm1799000000000 {
    name = 'ContactForm1799000000000'

    async up(queryRunner) {
        await queryRunner.query(`ALTER TABLE "meta" ADD "contactFormEmail" character varying(1024)`);
        await queryRunner.query(`ALTER TABLE "meta" ADD "contactFormRoomUrl" character varying(1024)`);
        await queryRunner.query(`ALTER TABLE "meta" ADD "contactFormSenderUsername" character varying(128)`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "meta" DROP COLUMN "contactFormSenderUsername"`);
        await queryRunner.query(`ALTER TABLE "meta" DROP COLUMN "contactFormRoomUrl"`);
        await queryRunner.query(`ALTER TABLE "meta" DROP COLUMN "contactFormEmail"`);
    }
}
