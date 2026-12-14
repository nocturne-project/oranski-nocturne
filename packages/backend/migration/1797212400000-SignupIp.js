/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class SignupIp1797212400000 {
    name = 'SignupIp1797212400000'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "user_signup_ip" ("userId" character varying(32) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "ip" character varying(128) NOT NULL, CONSTRAINT "PK_f4be9706cc6ec9deb1f01aaac87" PRIMARY KEY ("userId"))`);
        await queryRunner.query(`ALTER TABLE "user_signup_ip" ADD CONSTRAINT "FK_f4be9706cc6ec9deb1f01aaac87" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_pending" ADD "signupIp" character varying(128)`);
    }

    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE "user_pending" DROP COLUMN "signupIp"`);
        await queryRunner.query(`DROP TABLE "user_signup_ip"`);
    }
}
