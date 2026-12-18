import { MONTHS } from '#lib/matchview.ts';
/** Formatting and derivation helpers for the statistics page. */

export type Period = 'all' | 'year' | '90d';

export const PERIODS: { value: Period; label: string }[] = [
	{ value: 'all', label: 'All time' },
	{ value: 'year', label: 'This year' },
	{ value: '90d', label: '90 days' }
];

export type Metric = 'avg' | 'first9' | 'checkoutPct';

export const METRICS: { value: Metric; label: string }[] = [
	{ value: 'avg', label: 'Average' },
	{ value: 'first9', label: 'First 9' },
	{ value: 'checkoutPct', label: 'Checkout' }
];

const DASH = '\u2013';

/** One decimal, or a dash when there is nothing to show yet. */
export function fmtAvg(value: number | null | undefined): string {
	return value === null || value === undefined ? DASH : value.toFixed(1);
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
