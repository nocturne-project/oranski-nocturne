/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 場面ごとの飾り(紙吹雪・泡・流れ星など)。位置は固定の乱数で作り、開くたびに同じ形にする。

export type RecapParticle = {
	cls: string;
	style: Record<string, string>;
	text?: string;
	shape?: 'heart' | 'popper' | 'ribbon';
	color?: string;
};

export type RecapFx =
	'spin' | 'rings' | 'eq' | 'bubbles' | 'sun' | 'confetti' | 'shoot' | 'spot' | 'collide' |
	'words' | 'hearts' | 'sparks' | 'streaks' | 'orbit' | 'party';

const COLORS = ['#fff', '#e6d3ff', '#f0c674', '#ff9ecf'];
const CONFETTI = ['#8fe3ff', '#f0c674', '#b88fdc', '#ff9ecf'];

export function particlesFor(fx: RecapFx): RecapParticle[] {
	let seed = 7 + fx.length * 131 + fx.charCodeAt(0) * 17;
	const rand = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	const range = (a: number, b: number) => a + rand() * (b - a);
	const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
	const px = (v: number) => `${v.toFixed(1)}px`;
	const s = (v: number) => `${v.toFixed(2)}s`;
	const pc = (v: number) => `${v.toFixed(1)}%`;

	const out: RecapParticle[] = [];
	const add = (cls: string, style: Record<string, string> = {}, extra: Partial<RecapParticle> = {}) => out.push({ cls, style, ...extra });
	const many = (n: number, fn: (i: number) => void) => {
		for (let i = 0; i < n; i++) fn(i);
	};

	const burst = (n: number, left: string, top: string, x: number, y0: number, y1: number, delay0: number, delay1: number) => many(n, () => {
		const size = px(range(4, 11));
		add('b', { left, top, width: size, height: size, background: pick(COLORS), '--x': px(range(-x, x)), '--y': px(range(y0, y1)), animationDelay: s(range(delay0, delay1)) });
	});
	const fall = (n: number, shape?: 'heart') => many(n, () => {
		const color = pick(CONFETTI);
		const size = range(15, 25);
		add('cf', {
			left: pc(range(0, 100)),
			width: px(shape ? size : range(8, 10)),
			height: px(shape ? size : range(10, 15)),
			...(shape ? { color } : { background: color }),
			'--x': px(range(-60, 60)),
			'--r': `${Math.round(range(shape ? -600 : 670, shape ? 600 : 930))}deg`,
			animationDelay: s(range(0.5, 1.8)),
			animationDuration: s(range(2.3, 3.4)),
		}, shape ? { shape } : {});
	});

	switch (fx) {
		case 'spin':
			add('spin');
			burst(36, '50%', '45%', 250, -250, 250, 0.3, 0.4);
			add('flash');
			break;
		case 'rings':
			add('flash');
			['#e6d3ff', '#b88fdc', '#f0c674', '#fff'].forEach((c, k) => add('ring', { left: '50%', top: '30%', color: c, animationDelay: s(1.4 + 0.22 * k) }));
			break;
		case 'eq':
			many(15, k => add('eq', { left: pc(3 + 6.3 * k), height: px(range(120, 216)), background: pick(COLORS.slice(1)), animationDelay: s(range(0.1, 0.4)) }));
			break;
		case 'bubbles':
			many(24, () => {
				const size = px(range(8, 30));
				add('bu', { left: pc(range(0, 100)), width: size, height: size, animationDelay: s(range(0, 2.3)), animationDuration: s(range(3, 3.7)) });
			});
			break;
		case 'sun':
			add('sun');
			add('flare');
			break;
		case 'confetti':
			fall(56);
			break;
		case 'shoot':
			many(18, () => add('sh', { left: pc(range(48, 116)), top: pc(range(-8, 13)), animationDelay: s(range(0.7, 2.9)), animationDuration: s(range(0.8, 1.3)) }));
			break;
		case 'spot':
			add('spot');
			break;
		case 'collide':
			many(8, k => add('co', { top: pc(22 + 3 * k), [k % 2 ? 'right' : 'left']: '-180px', '--x': px(k % 2 ? -250 : 250), animationDelay: s(0.3 + 0.1 * k) }));
			burst(30, '50%', '28%', 220, -200, 200, 1.1, 1.2);
			break;
		case 'words':
			many(20, () => add('wd', {
				left: pc(range(2, 80)), color: pick(CONFETTI), '--r': `${Math.round(range(-18, 18))}deg`,
				animationDelay: s(range(0.8, 2.2)), animationDuration: s(range(2.3, 3.3)),
			}, { text: pick(['🥰', '❤️', '🤣', '😴', '👏', '✨']) }));
			break;
		case 'hearts':
			fall(28, 'heart');
			break;
		case 'sparks':
			many(44, () => {
				const size = px(range(10, 23));
				add('sp', { left: pc(range(0, 96)), top: pc(range(0, 96)), width: size, height: size, background: pick(COLORS), animationDelay: s(range(0.8, 3)) });
			});
			add('flash');
			break;
		case 'streaks':
			many(30, () => add('st', { top: pc(range(0, 100)), width: px(range(84, 214)), animationDelay: s(range(0, 1.2)), animationDuration: s(range(0.7, 0.8)) }));
			break;
		case 'orbit':
			many(30, k => {
				const size = px(range(6, 12));
				add('or', { left: '50%', top: '42%', width: size, height: size, background: pick(COLORS), '--a': `${k * 24}deg`, '--d': px(range(130, 250)), animationDelay: s(range(0.2, 0.6)) });
			});
			break;
		case 'party':
			burst(34, '22%', '24%', 260, -200, 200, 0.5, 1.9);
			burst(34, '78%', '36%', 260, -200, 200, 1.0, 1.9);
			add('popper', { left: '14px', bottom: '96px' }, { shape: 'popper' });
			add('popper rt', { right: '14px', bottom: '96px' }, { shape: 'popper' });
			many(18, k => add('rib', {
				left: k % 2 ? '86%' : '10%', bottom: '130px', color: pick(CONFETTI),
				'--x': px(k % 2 ? range(-260, -20) : range(20, 260)), '--y': px(range(-880, -350)), '--r': `${Math.round(range(-500, 500))}deg`,
				animationDelay: s([0.75, 1.3, 1.75][k % 3]),
			}, { shape: 'ribbon' }));
			many(50, k => add('ca', {
				left: k % 2 ? '86%' : '12%', bottom: '130px', background: pick(CONFETTI),
				'--x': px(k % 2 ? range(-260, 20) : range(-20, 260)), '--y': px(range(-880, -350)), '--r': `${Math.round(range(380, 870))}deg`,
				animationDelay: s([0.75, 1.2, 1.65][k % 3]),
			}));
			fall(50);
			break;
	}
	return out;
}
