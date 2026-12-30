import { describe, expect, test } from 'vitest';
import { findModerationTextProblem } from '../src/moderation-text.js';

describe('findModerationTextProblem', () => {
	test('空文字は「消す」操作なので通る', () => {
		expect(findModerationTextProblem('')).toBeNull();
	});

	test.each([
		['記号', '.'],
		['読点', '、'],
		['句読点の連続', '。。。。。。'],
		['半角の空白', '   '],
		['全角の空白', '\u3000\u3000\u3000'],
		['改行とタブ', '\n\n\t\n'],
		['ゼロ幅', '\u200B\u200C\u200D\uFEFF\u2060'],
		['ハングル充填文字', '\u3164\u115F\u1160\uFFA0\u3164'],
		['点字の空白', '\u2800\u2800\u2800'],
		['制御文字', '\u0000\u0007\u001B\u007F\u0085'],
		['双方向制御', '\u202A\u202E\u2066\u2069\u200E\u200F'],
		['タグ文字', '\u{E0061}\u{E0062}\u{E007F}'],
		['異体字セレクタだけ', '\uFE0F\uFE0F\u{E0100}'],
		['結合文字だけ', '\u0301\u0302\u0303\u3099'],
		['絵文字だけ', '😀🎉👍🏽👨‍👩‍👧'],
		['記号だけ', '★☆♪→※〜ー…'.replace('ー', '-')],
		['空白の仲間', '\u00A0\u00AD\u2003\u034F\u180E'],
	])('文字も数字も無い(%s)', (_, text) => {
		expect(findModerationTextProblem(text)).toBe('blank');
	});

	test.each(['a', '荒', '18', 'ng', 'あ。', '\u200B\u200B荒\u3164'])('短すぎる(%j)', text => {
		expect(findModerationTextProblem(text)).toBe('tooShort');
	});

	test.each([
		'ああああああああああああああああああああああああ',
		'あ\u200Bあ\u200Bあ',
		'ａａａＡＡＡ',
		'wwwwwww',
		'あいあいあいあい',
		'ああああああ荒らし',
		'あいうあいうあいう',
		'1111111111',
		'あ、あ、あ、あ、あ、あ',
		'荒らしの対応をしました。\nええええええええええええ 以上。',
	])('同じ文字のくり返し(%j)', text => {
		expect(findModerationTextProblem(text)).toBe('repeated');
	});

	test.each([
		'荒らし',
		'アンチ',
		'凍結者',
		'18歳未満',
		'海外IPからの登録',
		'30日以内に凍結した別のアカウントと同じ IP の記録があるため、凍結しました。同一人物と断定するものではありません。',
		'利用規約の禁止事項（荒らし行為：短時間の大量リノート）に基づき凍結しました。',
		'荒らしの対応をした別のアカウントと同じ IP の記録があるため、凍結しました。同一人物と断定するものではありません。',
		'利用規約のスパム行為の禁止に基づく運営の判断により凍結しました。',
		'海外のIPアドレスからの登録・利用が確認されたため凍結しました。',
		'Account deleted',
		'2026-12-30 凍結\n対象ノート: https://noc.ski/notes/a0000000000000 \n----------\n理由: 大量リノート 100000 件',
	])('そのまま通る(%j)', text => {
		expect(findModerationTextProblem(text)).toBeNull();
	});
});
