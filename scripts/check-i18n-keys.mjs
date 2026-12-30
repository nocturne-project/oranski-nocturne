/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 画面のコードが使う翻訳のキー(i18n.ts.* / i18n.tsx.*)が locales/ja-JP.yml にあるかを調べる。
// ja-JP.yml はすべての言語のフォールバックなので、ここに無いキーはどの言語でも空欄になる。
// 型の index signature のせいで型検査では見つからない。
// 使い方: node scripts/check-i18n-keys.mjs [--self-test]

import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const sourceDirs = [
	'packages/frontend/src',
	'packages/frontend-embed/src',
	'packages/frontend-shared/js',
	'packages/sw/src',
];

const segment = String.raw`(?:\s*\??\.\s*[A-Za-z_$][\w$]*|\s*(?:\?\.)?\[\s*(?:'[^'\n]*'|"[^"\n]*")\s*\])`;
const reference = new RegExp(String.raw`\bi18n\s*\.\s*(tsx?)\b(${segment}*)`, 'g');
const cast = /\(\s*(i18n\s*\.\s*tsx?\b[\w$?.'"\[\]]*)\s+as\s+[^()]*\)/g;

function findMissing(source, locale) {
	// コメント行と型キャストを外す(行番号は変えない)
	const text = source
		.replace(/<!--[\s\S]*?-->|(?<=^|[\s,{}(;])\/\*[\s\S]*?\*\//gm, comment => comment.replace(/[^\n]/g, ''))
		.replace(/^[ \t]*\/\/.*$/gm, '')
		.replace(cast, '$1');
	const missing = [];
	for (const match of text.matchAll(reference)) {
		const keys = [...match[2].matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*['"]([^'"\n]*)['"]\s*\]/g)].map(m => m[1] ?? m[2]);
		let node = locale;
		for (let i = 0; i < keys.length; i++) {
			// 文字列まで辿れたら、その先は String のメソッドなど
			if (typeof node !== 'object') break;
			if (!Object.hasOwn(node, keys[i]) || node[keys[i]] === '' || node[keys[i]] == null) {
				missing.push({ key: keys.slice(0, i + 1).join('.'), line: text.slice(0, match.index).split('\n').length });
				break;
			}
			node = node[keys[i]];
		}
	}
	return missing;
}

function selfTest() {
	const locale = { ok: 'a', empty: '', _g: { inner: 'b' } };
	const cases = [
		['i18n.ts.ok', []],
		['i18n.ts.ok.length', []],
		['i18n.ts.nothing', ['nothing']],
		['i18n.ts.empty', ['empty']],
		['i18n.ts._g.inner', []],
		['i18n.ts._g.nothing', ['_g.nothing']],
		['i18n.tsx._g.nothing({ n: 1 })', ['_g.nothing']],
		['i18n.ts[\'nothing\']', ['nothing']],
		['i18n.ts._g[name]', []],
		['(i18n.ts.nothing as string)', ['nothing']],
		['(i18n.ts as any).nothing', ['nothing']],
		['(i18n.ts._g as Record<string, string>)[name]', []],
		['// i18n.ts.nothing', []],
		['<!-- {{ i18n.ts.nothing }} -->', []],
		['x, /*{ text: i18n.ts.nothing },*/ y', []],
		['accept="image/*" i18n.ts.nothing /* */', ['nothing']],
	];
	for (const [source, expected] of cases) {
		const actual = findMissing(source, locale).map(m => m.key);
		if (JSON.stringify(actual) !== JSON.stringify(expected)) {
			console.error(`self-test NG: ${source} → ${JSON.stringify(actual)}(期待 ${JSON.stringify(expected)})`);
			process.exit(1);
		}
	}
}

selfTest();
if (process.argv.includes('--self-test')) {
	console.log('i18n keys self-test: OK');
	process.exit(0);
}

const require = createRequire(join(root, 'packages/i18n/package.json'));
const yaml = require('js-yaml');
const locale = yaml.load(readFileSync(join(root, 'locales/ja-JP.yml'), 'utf-8').replaceAll('\b', ''));

let files = 0;
let failures = 0;
for (const dir of sourceDirs) {
	for (const entry of readdirSync(join(root, dir), { recursive: true, withFileTypes: true })) {
		const path = join(entry.parentPath, entry.name);
		if (!entry.isFile() || !/\.(?:ts|vue)$/.test(entry.name) || path.includes('node_modules')) continue;
		files++;
		for (const { key, line } of findMissing(readFileSync(path, 'utf-8'), locale)) {
			console.error(`${relative(root, path)}:${line}: locales/ja-JP.yml に無いキー: ${key}`);
			failures++;
		}
	}
}

// 実行時に組み立てて引くキー(一覧の値がそのままキーになるもの)
const dynamic = [
	{ file: 'packages/misskey-js/src/consts.ts', array: 'permissions', key: '_permissions' },
	{ file: 'packages/misskey-js/src/consts.ts', array: 'notificationTypes', key: '_notification._types' },
	{ file: 'packages/misskey-js/src/consts.ts', array: 'moderationLogTypes', key: '_moderationLogTypes' },
	{ file: 'packages/frontend/src/widgets/index.ts', array: 'federationWidgets', key: '_widgets' },
	{ file: 'packages/frontend/src/widgets/index.ts', array: 'widgets', key: '_widgets' },
];
for (const { file, array, key } of dynamic) {
	const body = readFileSync(join(root, file), 'utf-8').match(new RegExp(String.raw`export const ${array} = \[([\s\S]*?)\]`))?.[1];
	const values = [...(body ?? '').replace(/\/\/.*$/gm, '').matchAll(/'([^'\n]+)'/g)].map(m => m[1]);
	if (values.length === 0) {
		console.error(`i18n keys: ${file} の ${array} が読めない`);
		failures++;
		continue;
	}
	const node = key.split('.').reduce((a, k) => a?.[k], locale);
	for (const value of values) {
		if (!node?.[value]) {
			console.error(`${file}: locales/ja-JP.yml に無いキー: ${key}.${value}`);
			failures++;
		}
	}
}

// 対象の置き場所が変わって何も調べなくなったら、通さない
if (files < 500) {
	console.error(`i18n keys: 調べたファイルが少なすぎる(${files})`);
	process.exit(1);
}
if (failures > 0) {
	console.error(`i18n keys: NG(${failures} 箇所)`);
	process.exit(1);
}
console.log(`i18n keys: OK(${files} ファイル)`);
