/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// ルーレットの円の形。角度は真上(針の位置)を 0 度として時計回り

/** 当たりの区画の中央が針の位置に来る回転角(5 周してから止まる) */
export function rouletteRotation(count: number, winner: number): number {
	return 360 * 5 - (winner + 0.5) * 360 / count;
}

/** 回転させた円で、針が指している区画の番号 */
export function rouletteIndexAtPointer(count: number, rotation: number): number {
	const angle = ((-rotation % 360) + 360) % 360;
	return Math.floor(angle / (360 / count));
}

function point(angle: number, radius: number): string {
	const rad = angle * Math.PI / 180;
	return `${(Math.sin(rad) * radius).toFixed(2)} ${(-Math.cos(rad) * radius).toFixed(2)}`;
}

/** 区画の扇形(SVG の path)。中心が原点 */
export function rouletteSlicePath(count: number, index: number, radius: number): string {
	const seg = 360 / count;
	return `M 0 0 L ${point(index * seg, radius)} A ${radius} ${radius} 0 ${seg > 180 ? 1 : 0} 1 ${point((index + 1) * seg, radius)} Z`;
}

/** 円の中に書く名前。入りきらない分は … にする(全部の名前は下の一覧に出す) */
export function rouletteLabel(item: string, max = 6): string {
	const chars = Array.from(item);
	return chars.length <= max ? item : `${chars.slice(0, max - 1).join('')}…`;
}
