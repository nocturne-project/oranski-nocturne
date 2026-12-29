/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class Terms1798600000000 {
	name = 'Terms1798600000000'

	async up(queryRunner) {
		await queryRunner.query(`CREATE TABLE "terms_version" ("id" character varying(32) NOT NULL, "version" integer NOT NULL, "termsBody" text NOT NULL, "guidelineBody" text NOT NULL DEFAULT '', "summary" text NOT NULL DEFAULT '', "publishedAt" TIMESTAMP WITH TIME ZONE, "requireConsent" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_terms_version_id" PRIMARY KEY ("id"))`);
		await queryRunner.query(`CREATE UNIQUE INDEX "IDX_terms_version_version" ON "terms_version" ("version") `);
		await queryRunner.query(`CREATE TABLE "terms_consent" ("userId" character varying(32) NOT NULL, "version" integer NOT NULL, "agreedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_terms_consent" PRIMARY KEY ("userId", "version"))`);
		await queryRunner.query(`CREATE TABLE "terms_exempt_user" ("userId" character varying(32) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_terms_exempt_user_userId" PRIMARY KEY ("userId"))`);
		await queryRunner.query(`ALTER TABLE "terms_consent" ADD CONSTRAINT "FK_terms_consent_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
		await queryRunner.query(`ALTER TABLE "terms_exempt_user" ADD CONSTRAINT "FK_terms_exempt_user_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);

		// 第1版は、いま利用規約の URL が指しているページの本文をそのまま写す。再同意は求めない。
		// 指し先がこのサーバーの公開ページでなければ、何も入れない。
		await queryRunner.query(`
			INSERT INTO "terms_version" ("id", "version", "termsBody", "publishedAt", "requireConsent")
			SELECT 'terms00000000001', 1, t."body", t."updatedAt", false FROM (
				SELECT p."updatedAt", (
					SELECT string_agg(b."value"->>'text', E'\\n\\n' ORDER BY b."ord")
					FROM jsonb_array_elements(p."content") WITH ORDINALITY AS b("value", "ord")
					WHERE b."value"->>'type' = 'text'
				) AS "body"
				FROM "meta" m
				JOIN "user" u ON u."host" IS NULL AND u."usernameLower" = lower(substring(m."termsOfServiceUrl" from '/@([^/@]+)/pages/[^/?#]+/?$'))
				JOIN "page" p ON p."userId" = u."id" AND p."visibility" = 'public' AND p."name" = substring(m."termsOfServiceUrl" from '/pages/([^/?#]+)/?$')
				LIMIT 1
			) t
			WHERE t."body" IS NOT NULL
		`);
	}

	async down(queryRunner) {
		await queryRunner.query(`DROP TABLE "terms_exempt_user"`);
		await queryRunner.query(`DROP TABLE "terms_consent"`);
		await queryRunner.query(`DROP TABLE "terms_version"`);
	}
}
