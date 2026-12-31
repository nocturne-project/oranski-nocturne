/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// フォーク(noc.ski)のイメージのビルドで、版にビルドの日時(日本時間)を足す。
// 本家の版の数字は変えず build metadata(+nc.YYYYMMDDHHmm)にするので、版の大小の比較は変わらない。
// 文字列は毎回変わるので、版で持っている画面のキャッシュ(テーマ・言語など)はデプロイのたびに切り替わる。

import * as fs from 'node:fs';

const path = import.meta.dirname + '/../package.json';
const json = JSON.parse(fs.readFileSync(path, 'utf-8'));
const stamp = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().replace(/\D/g, '').slice(0, 12);
json.version = `${json.version.split('+')[0]}+nc.${stamp}`;
fs.writeFileSync(path, JSON.stringify(json, null, '\t') + '\n', 'utf-8');
console.log(`version: ${json.version}`);
