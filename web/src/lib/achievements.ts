import type { components } from './api/schema.d.ts';

/** What the achievement screens derive from the server's list. */

export type Achievement = components['schemas']['AchievementOut'];
export type Award = components['schemas']['AwardOut'];

export type Tone = 'red' | 'green' | 'dark' | 'light' | 'brass';

/** Medals wear the colours of the dartboard, one per group. */
const TONES: Record<string, Tone> = {
	Scoring: 'red',
	Finishing: 'green',
	'Trick shots': 'dark',
	'Cricket and Clock': 'light',
	Winning: 'brass',
	'At the oche': 'green'
};

export function toneOf(group: string): Tone {
	return TONES[group] ?? 'dark';
}

export interface Progress {
	/** 0 to 1 towards the next level; 1 when every level is reached. */
	share: number;
	/** "88 of 100", "Best so far 46.4", or empty while there is nothing to tell. */
	text: string;
	done: boolean;
	/** The goal to show: the next one, or the last when all are reached. */
	goal: string;
}

const NUMBER = new Intl.NumberFormat('en');

/** Cut, not rounded: 59.96 must not look like the 60 it is not. */
export function plain(value: number): string {
	return NUMBER.format(Math.floor(value * 10 + 1e-9) / 10);
}

export function progress(a: Achievement): Progress {
	const done = a.level >= a.goals.length;
	const goal = a.texts[Math.min(a.level, a.texts.length - 1)];
	const value = a.value ?? null;
	const best = value === null ? '' : `Best so far ${plain(value)}`;
	if (done) {
		const text = a.kind === 'count' ? (value === null ? '' : `${plain(value)} so far`) : best;
		return { share: 1, text: a.goals.length === 1 ? '' : text, done, goal };
	}
	const next = a.goals[a.level];
	if (value === null) {
		return {
			share: 0,
			text: a.kind === 'count' && next > 1 ? `0 of ${plain(next)}` : '',
			done,
			goal
		};
	}
	const share = Math.max(0, Math.min(1, a.kind === 'least' ? next / value : value / next));
	return {
		share,
		text: a.kind === 'count' ? `${plain(value)} of ${plain(next)}` : best,
		done,
		goal
	};
}

/** The achievements closest to their next level. Only what adds up: a best value does not creep closer. */
export function nextUp(list: readonly Achievement[], count: number): Achievement[] {
	return list
		.map((a) => ({ a, p: progress(a) }))
		.filter(({ a, p }) => a.kind === 'count' && !p.done && p.share > 0)
		.sort((x, y) => y.p.share - x.p.share)
		.slice(0, count)
		.map(({ a }) => a);
}

export function groups(list: readonly Achievement[]): { name: string; items: Achievement[] }[] {
	const out = new Map<string, Achievement[]>();
	for (const a of list) out.set(a.group, [...(out.get(a.group) ?? []), a]);
	return [...out].map(([name, items]) => ({ name, items }));
}

export function tally(list: readonly Achievement[]) {
	return {
		reached: list.filter((a) => a.level > 0).length,
		all: list.length,
		levels: list.reduce((sum, a) => sum + a.level, 0),
		allLevels: list.reduce((sum, a) => sum + a.goals.length, 0)
	};
}

/** The rarest awards of a match, saving the best for last. The server lists the rarest first. */
export function ceremony(awards: readonly Award[], most: number): Award[] {
	return awards.slice(0, most).reverse();
}

/** "Level 2 of 4", or empty when there is only one. */
export function levelText(award: Pick<Award, 'level' | 'levels'>): string {
	if (award.levels === 1) return '';
	return award.level === award.levels ? 'Highest level' : `Level ${award.level} of ${award.levels}`;
}

/** Whether nobody else has the achievement. */
export function onlyOne(award: Pick<Award, 'holders'>): boolean {
	return award.holders === 1;
}

/**
 * SVG path of segment `i` of `n` in a ring around 50,50, clockwise from the top, with wires between.
 * `share` draws only the first part of it.
 */
export function segment(i: number, n: number, inner: number, outer: number, share = 1): string {
	const gap = n === 1 ? 0 : 5;
	if (n === 1 && share >= 1) {
		const ring = (r: number, sweep: number) =>
			`M50 ${50 - r}A${r} ${r} 0 1 ${sweep} 50 ${50 + r}A${r} ${r} 0 1 ${sweep} 50 ${50 - r}Z`;
		return ring(outer, 1) + ring(inner, 0);
	}
	const step = 360 / n;
	const at = (deg: number, r: number) => {
		const a = ((deg - 90) * Math.PI) / 180;
		return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
	};
	const from = i * step + gap / 2;
	const to = from + (step - gap) * share;
	const large = to - from > 180 ? 1 : 0;
	return `M${at(from, outer)}A${outer} ${outer} 0 ${large} 1 ${at(to, outer)}L${at(to, inner)}A${inner} ${inner} 0 ${large} 0 ${at(from, inner)}Z`;
}
