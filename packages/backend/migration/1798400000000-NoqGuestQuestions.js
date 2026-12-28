/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class NoqGuestQuestions1798400000000 {
	name = 'NoqGuestQuestions1798400000000'

	async up(queryRunner) {
		await queryRunner.query(`ALTER TABLE "noq_user_setting" ADD "acceptGuestQuestions" boolean NOT NULL DEFAULT false`);
		await queryRunner.query(`COMMENT ON COLUMN "noq_user_setting"."acceptGuestQuestions" IS 'ログインしていないユーザーの質問を受け付ける'`);
		await queryRunner.query(`ALTER TABLE "noq_question" ADD "isFromGuest" boolean NOT NULL DEFAULT false`);
		await queryRunner.query(`COMMENT ON COLUMN "noq_question"."isFromGuest" IS 'ログインしていないユーザーからの質問'`);
	}

	async down(queryRunner) {
		await queryRunner.query(`ALTER TABLE "noq_question" DROP COLUMN "isFromGuest"`);
		await queryRunner.query(`ALTER TABLE "noq_user_setting" DROP COLUMN "acceptGuestQuestions"`);
	}
}
