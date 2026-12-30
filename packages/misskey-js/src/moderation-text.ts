/**
 * モデレーションノート・凍結理由に「中身のない文」が登録されるのを防ぐ判定。
 * サーバー(admin の API)と画面の入力欄の両方がこれを使う。
 *
 * - `''` は「消す」操作なので問題なし。
 * - 数えるのは文字と数字だけ(空白・改行・記号・絵文字・制御文字・結合文字・見えない文字は数えない)。
 */
export type ModerationTextProblem = 'blank' | 'tooShort' | 'repeated';

export const moderationTextMinLength = 3;

export function findModerationTextProblem(text: string): ModerationTextProblem | null {
	if (text === '') return null;

	// NFKC のあとに、画面に出ない文字(ゼロ幅・ハングル充填文字・異体字セレクタ・双方向制御・タグ文字など)を落とす
	const meaningful = text
		.normalize('NFKC')
		.replace(/\p{Default_Ignorable_Code_Point}/gu, '')
		.toLowerCase()
		.match(/[\p{L}\p{N}]/gu) ?? [];

	if (meaningful.length === 0) return 'blank';
	if (meaningful.length < moderationTextMinLength) return 'tooShort';

	const counts = new Map<string, number>();
	for (const c of meaningful) counts.set(c, (counts.get(c) ?? 0) + 1);

	// 2 種類以下の文字だけ(「あああ」「wwww」「あいあい」)
	if (counts.size < 3) return 'repeated';
	// 1 つの文字が半分を超える(「ああああああ荒らし」)
	if (meaningful.length >= 6 && Math.max(...counts.values()) * 2 > meaningful.length) return 'repeated';
	// 短い並びの繰り返し(「あいうあいうあいう」)
	for (const unit of [3, 4]) {
		if (meaningful.length >= unit * 3 && meaningful.every((c, i) => c === meaningful[i % unit])) return 'repeated';
	}
	// 同じ文字が 10 個以上続く(長い文の一部に混ぜた場合。数字は対象外)
	if (/(\p{L})\1{9}/u.test(meaningful.join(''))) return 'repeated';

	return null;
}
