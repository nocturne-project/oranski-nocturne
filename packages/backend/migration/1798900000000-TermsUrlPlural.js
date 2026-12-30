/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class TermsUrlPlural1798900000000 {
	name = 'TermsUrlPlural1798900000000'

	async up(queryRunner) {
		await queryRunner.query(`UPDATE "meta" SET "termsOfServiceUrl" = "termsOfServiceUrl" || 's' WHERE "termsOfServiceUrl" LIKE '%/term'`);
	}

	async down(queryRunner) {
		await queryRunner.query(`UPDATE "meta" SET "termsOfServiceUrl" = left("termsOfServiceUrl", -1) WHERE "termsOfServiceUrl" LIKE '%/terms'`);
	}
}
