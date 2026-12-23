import type { components } from '#lib/api/schema.d.ts';
import { MONTHS } from '#lib/matchview.ts';

/** Formatting and derivation helpers for the statistics page. */

export type Period = 'all' | 'year' | '90d';

export const PERIODS: { value: Period; label: string }[] = [
	{ value: 'all', label: 'All time' },
	{ value: 'year', label: 'This year' },
	{ value: '90d', label: '90 days' }
];

export type Game = 'x01' | 'cricket' | 'atc';

export const GAMES: { value: Game; label: string }[] = [
	{ value: 'x01', label: 'X01' },
	{ value: 'cricket', label: 'Cricket' },
	{ value: 'atc', label: 'Clock' }
];

export const GAME_NAMES: Record<Game, string> = {
	x01: 'X01',
	cricket: 'Cricket',
	atc: 'Around the Clock'
};

export function parseGame(raw: string | null | undefined): Game {
	return GAMES.find((g) => g.value === raw)?.value ?? 'x01';
}

export type Metric = 'avg' | 'first9' | 'checkoutPct' | 'mpr' | 'hitRate';

/** What the trend can show, per game; the first one is shown to begin with. */
export const METRICS: Record<Game, { value: Metric; label: string }[]> = {
	x01: [
		{ value: 'avg', label: 'Average' },
		{ value: 'first9', label: 'First 9' },
		{ value: 'checkoutPct', label: 'Checkout' }
	],
	cricket: [{ value: 'mpr', label: 'Marks per round' }],
	atc: [{ value: 'hitRate', label: 'Hit rate' }]
};

const DASH = '\u2013';

/** One decimal, or a dash when there is nothing to show yet. */
export function fmtAvg(value: number | null | undefined): string {
	return value === null || value === undefined ? DASH : value.toFixed(1);
}

/** Marks per round, with the two decimals the scoring screen shows too. */
export function fmtMpr(value: number | null | undefined): string {
	return value === null || value === undefined ? DASH : value.toFixed(2);
}

/** A percentage without a pointless ".0": 50% or 33.3%. */
export function fmtPct(value: number | null | undefined): string {
	if (value === null || value === undefined) return DASH;
	return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

export function fmtCount(value: number | null | undefined): string {
	return value === null || value === undefined ? DASH : String(value);
}

/** Share of `won` in `played`, as a whole percent; null before the first match. */
export function winRate(won: number, played: number): number | null {
	return played > 0 ? Math.round((100 * won) / played) : null;
}

/** The `from` bound of a period as an ISO string; all time has none. */
export function periodFrom(period: Period, now: Date = new Date()): string | undefined {
	if (period === 'year') return new Date(now.getFullYear(), 0, 1).toISOString();
	if (period === '90d') return new Date(now.getTime() - 90 * 86_400_000).toISOString();
	return undefined;
}

export function parsePeriod(raw: string | null | undefined): Period {
	return raw === 'year' || raw === '90d' ? raw : 'all';
}

/** Trailing mean over the last `window` values (shorter at the start). */
export function rollingMean(values: number[], window: number): number[] {
	const out: number[] = [];
	let sum = 0;
	for (let i = 0; i < values.length; i++) {
		sum += values[i];
		if (i >= window) sum -= values[i - window];
		out.push(sum / Math.min(i + 1, window));
	}
	return out;
}

export interface TrendPoint {
	t: string;
	value: number;
	n: number;
}

export interface ChartData {
	/** uPlot wants x in seconds. */
	xs: number[];
	ys: number[];
	smooth: number[];
}

export function chartData(points: TrendPoint[], window = 5): ChartData {
	const xs: number[] = [];
	const ys: number[] = [];
	for (const p of points) {
		const ms = new Date(p.t).getTime();
		if (Number.isNaN(ms)) continue;
		xs.push(Math.floor(ms / 1000));
		ys.push(p.value);
	}
	return { xs, ys, smooth: rollingMean(ys, window) };
}

/** Names for opponent ids, "Ann and Ben" / "Ann, Ben and Cy"; unknown ids are skipped. */
export function namesList(ids: number[], names: Map<number, string>): string {
	const list = ids.map((id) => names.get(id)).filter((n): n is string => Boolean(n));
	if (list.length <= 1) return list[0] ?? '';
	return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** "Won 2:1 ..." is not known here; the list just says won or lost. */
export function resultWord(won: boolean): string {
	return won ? 'Won' : 'Lost';
}

/**
 * Labels for the time axis of a chart ("3 Dec", or "Dec 2026" when the ticks are months apart).
 * Ticks are unix seconds; a label that would repeat the one before it is left empty.
 */
export function axisDates(ticks: number[], step: number): string[] {
	let last = '';
	return ticks.map((t) => {
		const d = new Date(t * 1000);
		const month = MONTHS[d.getMonth()];
		const text = step >= 28 * 86_400 ? `${month} ${d.getFullYear()}` : `${d.getDate()} ${month}`;
		const label = text === last ? '' : text;
		last = text;
		return label;
	});
}

export type X01Stats = components['schemas']['PlayerStatsOut'];
export type CricketStats = components['schemas']['CricketStatsOut'];
export type AtcStats = components['schemas']['AtcStatsOut'];
type AnyStats = X01Stats | CricketStats | AtcStats;

export interface Figure {
	label: string;
	value: string;
	hint?: string;
}

/** What the page shows for a player in one game. */
export interface Sheet {
	game: Game;
	played: number;
	headline: Figure[];
	detail: Figure[];
	recent: X01Stats['recent'];
	/** Legs without darts, which some numbers leave out. */
	scoreOnlyLegs: number;
	/** Around the Clock: hits per number. */
	numbers: AtcStats['numbers'];
	/** How the average of a match is written, and what it is called. */
	average: (value: number | null | undefined) => string;
	averageName: string;
}

function wins(stats: AnyStats): Figure {
	return {
		label: 'Win rate',
		value: fmtPct(winRate(stats.matchesWon, stats.matchesPlayed)),
		hint: `${stats.matchesWon} of ${stats.matchesPlayed} matches`
	};
}

function legs(stats: AnyStats): Figure {
	return { label: 'Legs won', value: `${stats.legsWon} of ${stats.legsPlayed}` };
}

function dartCount(darts: number | null | undefined): string {
	return darts === null || darts === undefined ? DASH : `${darts} darts`;
}

export function x01Sheet(stats: X01Stats): Sheet {
	return {
		game: 'x01',
		played: stats.matchesPlayed,
		headline: [
			{ label: '3-dart average', value: fmtAvg(stats.avg) },
			{ label: 'First 9', value: fmtAvg(stats.first9Avg) },
			{
				label: 'Checkout',
				value: fmtPct(stats.checkoutPct),
				hint: stats.checkoutPct === null ? 'needs dart-by-dart entry' : undefined
			},
			wins(stats)
		],
		detail: [
			{ label: 'Matches', value: fmtCount(stats.matchesPlayed) },
			legs(stats),
			{ label: 'Highest checkout', value: fmtCount(stats.highestCheckout) },
			{ label: 'Best leg', value: dartCount(stats.bestLeg) },
			{ label: 'Highest turn', value: fmtCount(stats.highestTurn || null) },
			{ label: '180s', value: fmtCount(stats.count180) },
			{ label: '140+', value: fmtCount(stats.count140) },
			{ label: '100+', value: fmtCount(stats.count100) },
			{ label: 'Busts', value: fmtCount(stats.busts) },
			{ label: 'Darts thrown', value: fmtCount(stats.darts) }
		],
		recent: stats.recent,
		scoreOnlyLegs: stats.scoreOnlyLegs,
		numbers: [],
		average: fmtAvg,
		averageName: 'average'
	};
}

export function cricketSheet(stats: CricketStats): Sheet {
	return {
		game: 'cricket',
		played: stats.matchesPlayed,
		headline: [
			{ label: 'Marks per round', value: fmtMpr(stats.mpr) },
			{ label: 'Best turn', value: fmtCount(stats.bestTurn), hint: 'marks' },
			{
				label: 'Best leg',
				value: fmtCount(stats.bestLeg),
				hint: stats.bestLeg === null ? undefined : 'darts'
			},
			wins(stats)
		],
		detail: [
			legs(stats),
			{ label: '9 marks', value: fmtCount(stats.count9) },
			{ label: '5+ marks', value: fmtCount(stats.count5) },
			{ label: 'Marks', value: fmtCount(stats.marks) },
			{ label: 'Darts thrown', value: fmtCount(stats.darts) }
		],
		recent: stats.recent,
		scoreOnlyLegs: 0,
		numbers: [],
		average: fmtMpr,
		averageName: 'marks per round'
	};
}

export function atcSheet(stats: AtcStats): Sheet {
	return {
		game: 'atc',
		played: stats.matchesPlayed,
		headline: [
			{
				label: 'Hit rate',
				value: fmtPct(stats.hitRate),
				hint: `${stats.hits} of ${stats.darts} darts`
			},
			{ label: 'Best turn', value: `+${stats.bestTurn}`, hint: 'numbers' },
			{
				label: 'Best leg',
				value: fmtCount(stats.bestLeg),
				hint: stats.bestLeg === null ? undefined : 'darts'
			},
			wins(stats)
		],
		detail: [
			legs(stats),
			{ label: 'Three hits in a turn', value: fmtCount(stats.perfectTurns) },
			{ label: 'Darts thrown', value: fmtCount(stats.darts) }
		],
		recent: stats.recent,
		scoreOnlyLegs: 0,
		numbers: stats.numbers,
		average: fmtPct,
		averageName: 'hit rate'
	};
}
