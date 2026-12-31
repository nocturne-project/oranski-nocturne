/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 画面の資産(/vite)はビルドのたびに名前が変わる。入れ替え中の新旧の Pod と、開いたままの古い画面が
// どちらの版の資産も引けるように、直近の版の分を共有の置き場に残す。

import { promises as fsp } from 'node:fs';
import { dirname, join, relative } from 'node:path';

async function listFiles(root: string, dir = root): Promise<string[]> {
	const entries = await fsp.readdir(dir, { withFileTypes: true });
	const found = await Promise.all(entries.map(async entry => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return await listFiles(root, path);
		return [relative(root, path)];
	}));
	return found.flat();
}

/**
 * ビルドした資産を置き場に写し、直近 keep 版に無いファイルを消す。
 * @returns 静的配信の root に足すディレクトリ
 */
export async function archiveViteAssets(source: string, archive: string, buildId: string, keep = 5): Promise<string> {
	const filesDir = join(archive, 'files');
	const buildsDir = join(archive, 'builds');
	await fsp.mkdir(filesDir, { recursive: true });
	await fsp.mkdir(buildsDir, { recursive: true });

	// 名前に内容の版が入っていないもの(manifest.json・loader/)は残さない
	const files = (await listFiles(source)).filter(file => file !== 'manifest.json' && !file.startsWith('loader/'));

	// 別の Pod の掃除に消されないよう、写す前に一覧を置く
	await fsp.writeFile(join(buildsDir, `${buildId}.txt`), files.join('\n'), 'utf-8');

	for (const file of files) {
		const to = join(filesDir, file);
		if (await fsp.stat(to).then(() => true, () => false)) continue;
		await fsp.mkdir(dirname(to), { recursive: true });
		// 書きかけを配らないよう、別の名前で写してから置き換える
		const tmp = `${to}.tmp-${process.pid}`;
		await fsp.copyFile(join(source, file), tmp);
		await fsp.rename(tmp, to);
	}

	const builds = await Promise.all((await fsp.readdir(buildsDir)).map(async name => ({
		name,
		mtime: (await fsp.stat(join(buildsDir, name))).mtimeMs,
	})));
	builds.sort((a, b) => b.mtime - a.mtime);

	const old = builds.slice(keep);
	if (old.length > 0) {
		const kept = new Set<string>();
		for (const build of builds.slice(0, keep)) {
			for (const file of (await fsp.readFile(join(buildsDir, build.name), 'utf-8')).split('\n')) kept.add(file);
		}
		for (const file of await listFiles(filesDir)) {
			if (!kept.has(file)) await fsp.rm(join(filesDir, file), { force: true });
		}
		for (const build of old) await fsp.rm(join(buildsDir, build.name), { force: true });
	}

	return filesDir;
}
