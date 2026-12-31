/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 添付の並べ方。指定の無いノートは今まで通り(MkMediaList の格子)で表示する

import * as Misskey from 'misskey-js';
import { isPreviewable, getType } from '@/utility/lightbox.js';

export type MediaLayout = NonNullable<Misskey.entities.Note['mediaLayout']>;

export const mediaLayouts: MediaLayout[] = ['hero', 'swipe', 'tanzaku', 'stack', 'scatter', 'tate', 'compare', 'playlist', 'cover'];

function typesOf(files: Misskey.entities.DriveFile[]) {
	const previewable = files.filter(file => isPreviewable(file.type));
	return {
		images: previewable.filter(file => getType(file.type) === 'image').length,
		videos: previewable.filter(file => getType(file.type) === 'video').length,
		audios: previewable.filter(file => getType(file.type) === 'audio').length,
	};
}

/** この添付で使える並べ方か(音声は画像・動画の下にまとめるので、枚数は画像と動画で数える) */
export function canUseMediaLayout(layout: MediaLayout, files: Misskey.entities.DriveFile[]): boolean {
	const { images, videos, audios } = typesOf(files);
	switch (layout) {
		case 'compare': return images === 2 && videos === 0;
		case 'playlist': return audios >= 2 && images + videos === 0;
		case 'cover': return audios >= 1 && images === 1 && videos === 0;
		default: return images + videos >= 2;
	}
}

export function availableMediaLayouts(files: Misskey.entities.DriveFile[]): MediaLayout[] {
	return mediaLayouts.filter(layout => canUseMediaLayout(layout, files));
}

/** 実際に使う並べ方。使えない指定・知らない値は null(今まで通り) */
export function effectiveMediaLayout(layout: string | null | undefined, files: Misskey.entities.DriveFile[]): MediaLayout | null {
	const known = mediaLayouts.find(x => x === layout);
	return known != null && canUseMediaLayout(known, files) ? known : null;
}
