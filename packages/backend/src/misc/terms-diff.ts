/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type TermsDoc = { termsBody: string; guidelineBody: string };

export type TermsDiffHunk = {
	part: 'terms' | 'guideline';
	heading: string | null;
	kind: 'added' | 'changed' | 'removed';
	before: string[];
	after: string[];
};

export type TermsDiff = { added: number; changed: number; removed: number; hunks: TermsDiffHunk[] };

const MAX_LINES = 4000;

/** 書式の違いを差分にしないために、飾りと箇条書きの記号を落とす */
function normalize(line: string): string {
	return line
		.replace(/\$\[x[234] ([^\]]*)\]/g, '$1')
		.trim()
		.replace(/^(?:#{1,6}\s+|[-・]\s*|\d{1,3}\.\s+)/, '')
		.trim();
}

function isHeading(raw: string): boolean {
	return /^\s*(#{1,6}\s|(\$\[x[234] )?■|【[^】]*】\s*$)/.test(raw);
}

type Line = { text: string; heading: string | null };

function toLines(body: string): Line[] {
	const lines: Line[] = [];
	let heading: string | null = null;
	for (const raw of body.split('\n')) {
		const text = normalize(raw);
		if (text === '') continue;
		if (isHeading(raw)) heading = text.replace(/^■\s*/, '');
		lines.push({ text, heading });
		if (lines.length >= MAX_LINES) break;
	}
	return lines;
}

function diffPart(part: TermsDiffHunk['part'], before: string, after: string): TermsDiffHunk[] {
	const a = toLines(before);
	const b = toLines(after);
	// 最長共通部分列
	const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			table[i][j] = a[i].text === b[j].text ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
		}
	}

	const hunks: TermsDiffHunk[] = [];
	let removed: Line[] = [];
	let added: Line[] = [];
	const flush = () => {
		if (removed.length === 0 && added.length === 0) return;
		hunks.push({
			part,
			heading: (added[0] ?? removed[0]).heading,
			kind: removed.length === 0 ? 'added' : added.length === 0 ? 'removed' : 'changed',
			before: removed.map(x => x.text),
			after: added.map(x => x.text),
		});
		removed = [];
		added = [];
	};

	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i].text === b[j].text) {
			flush();
			i++;
			j++;
		} else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) {
			removed.push(a[i++]);
		} else {
			added.push(b[j++]);
		}
	}
	flush();
	return hunks;
}

export function diffTerms(before: TermsDoc, after: TermsDoc): TermsDiff {
	const hunks = [
		...diffPart('terms', before.termsBody, after.termsBody),
		...diffPart('guideline', before.guidelineBody, after.guidelineBody),
	];
	return {
		added: hunks.filter(x => x.kind === 'added').length,
		changed: hunks.filter(x => x.kind === 'changed').length,
		removed: hunks.filter(x => x.kind === 'removed').length,
		hunks,
	};
}

/** 運営の画面の「差分から要約の下書きを作る」 */
export function draftSummary(diff: TermsDiff): string {
	const names = { added: '追加しました', changed: '変更しました', removed: '削除しました' };
	const lines = diff.hunks.map(h => {
		const where = h.heading ?? (h.part === 'terms' ? '利用規約' : 'ガイドライン');
		return `「${where}」の内容を${names[h.kind]}`;
	});
	return [...new Set(lines)].join('\n');
}
