/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class Playlist1798400000000 {
    name = 'Playlist1798400000000'

    async up(queryRunner) {
        await queryRunner.query(`CREATE TABLE "playlist" ("id" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "name" character varying(100) NOT NULL, "visibility" character varying(16) NOT NULL DEFAULT 'private', CONSTRAINT "PK_playlist_id" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_playlist_userId" ON "playlist" ("userId")`);
        await queryRunner.query(`CREATE TABLE "playlist_item" ("id" character varying(32) NOT NULL, "playlistId" character varying(32) NOT NULL, "noteId" character varying(32) NOT NULL, "fileId" character varying(32) NOT NULL, "position" integer NOT NULL, CONSTRAINT "PK_playlist_item_id" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_playlist_item_playlistId" ON "playlist_item" ("playlistId")`);
        await queryRunner.query(`CREATE INDEX "IDX_playlist_item_noteId" ON "playlist_item" ("noteId")`);
        await queryRunner.query(`CREATE INDEX "IDX_playlist_item_fileId" ON "playlist_item" ("fileId")`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_playlist_item_unique" ON "playlist_item" ("playlistId", "noteId", "fileId")`);
        await queryRunner.query(`ALTER TABLE "playlist" ADD CONSTRAINT "FK_playlist_userId" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "playlist_item" ADD CONSTRAINT "FK_playlist_item_playlistId" FOREIGN KEY ("playlistId") REFERENCES "playlist"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "playlist_item" ADD CONSTRAINT "FK_playlist_item_noteId" FOREIGN KEY ("noteId") REFERENCES "note"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "playlist_item" ADD CONSTRAINT "FK_playlist_item_fileId" FOREIGN KEY ("fileId") REFERENCES "drive_file"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE "playlist_item"`);
        await queryRunner.query(`DROP TABLE "playlist"`);
    }
}
