/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 添付ファイル 1 つをミニプレイヤーで再生する(利用者の操作の中で呼ぶ)

import * as Misskey from 'misskey-js';
import { playingPositionOf, playInMiniPlayer } from '@/utility/mini-player.js';

export function canPlayInMiniPlayer(file: Misskey.entities.DriveFile): boolean {
	return file.type.startsWith('audio') || file.type.startsWith('video');
}

export function playFileInMiniPlayer(file: Misskey.entities.DriveFile, revealed?: boolean): void {
	playInMiniPlayer([{ file, revealed }], 0, { startAt: playingPositionOf(file.url) });
}
