/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

const isConcurrentIndexMigrationEnabled = process.env.MISSKEY_MIGRATION_CREATE_INDEX_CONCURRENTLY === '1';

// みつけるの「動画」タブ用。ローカルの公開で添付があるノートだけの部分索引(全体の 1% 未満)
export class NotePublicLocalFilesIndex1798900000000 {
	name = 'NotePublicLocalFilesIndex1798900000000';
	transaction = isConcurrentIndexMigrationEnabled ? false : undefined;

	async up(queryRunner) {
		const create = isConcurrentIndexMigrationEnabled ? 'CREATE INDEX CONCURRENTLY' : 'CREATE INDEX';
		if (isConcurrentIndexMigrationEnabled) {
			// 途中で止まった索引(invalid)は作り直す
			const rows = await queryRunner.query('SELECT indisvalid FROM pg_index INNER JOIN pg_class ON pg_index.indexrelid = pg_class.oid WHERE pg_class.relname = \'IDX_NOTE_PUBLIC_LOCAL_FILES\'');
			if (rows.length > 0 && rows[0].indisvalid === true) return;
			await queryRunner.query('DROP INDEX IF EXISTS "IDX_NOTE_PUBLIC_LOCAL_FILES"');
		}
		await queryRunner.query(`${create} "IDX_NOTE_PUBLIC_LOCAL_FILES" ON "note" ("id") WHERE "visibility" = 'public' AND "userHost" IS NULL AND "channelId" IS NULL AND "fileIds" != '{}'`);
	}

	async down(queryRunner) {
		const concurrently = isConcurrentIndexMigrationEnabled ? 'CONCURRENTLY' : '';
		await queryRunner.query(`DROP INDEX ${concurrently} IF EXISTS "IDX_NOTE_PUBLIC_LOCAL_FILES"`);
	}
}
