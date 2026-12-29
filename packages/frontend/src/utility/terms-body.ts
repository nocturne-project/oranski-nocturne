/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type TermsBlock = { type: 'h3' | 'h4' | 'ol' | 'ul' | 'p'; items: string[] };
export type TermsSection = { title: string; blocks: TermsBlock[] };

/** 「## 見出し」を持つ本文を節に分ける。持たなければ null */
export function parseTermsBody(body: string): { intro: TermsBlock[]; sections: TermsSection[] } | null {
	if (!/^## /m.test(body)) return null;
	const intro: TermsBlock[] = [];
	const sections: TermsSection[] = [];
	let blocks = intro;
	let last: TermsBlock | null = null;

	const add = (type: TermsBlock['type'], text: string) => {
		if (last?.type === type && type !== 'h3' && type !== 'h4') {
			last.items.push(text);
		} else {
			last = { type, items: [text] };
			blocks.push(last);
		}
	};

	for (const line of body.split('\n')) {
		let m: RegExpMatchArray | null;
		if (line.trim() === '') {
			last = null;
		} else if ((m = line.match(/^## (.+)$/))) {
			const section: TermsSection = { title: m[1].trim(), blocks: [] };
			sections.push(section);
			blocks = section.blocks;
			last = null;
		} else if ((m = line.match(/^### (.+)$/))) {
			add('h3', m[1].trim());
		} else if ((m = line.match(/^#### (.+)$/))) {
			add('h4', m[1].trim());
		} else if ((m = line.match(/^\s*\d{1,3}\.\s+(.+)$/))) {
			add('ol', m[1]);
		} else if ((m = line.match(/^\s*[-・]\s*(.+)$/))) {
			add('ul', m[1]);
		} else {
			add('p', line);
		}
	}
	return { intro, sections };
}
