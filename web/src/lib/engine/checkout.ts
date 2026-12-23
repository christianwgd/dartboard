// What to throw next: the finish for the score left, or the dart that sets one up for the next visit.
// The table is worked out ahead of time by scripts/checkout-table.mjs, so a lookup costs nothing here.
import { NEXT_DART } from './checkout-table.ts';
import { dartPoints, type Dart, type OutRule } from './x01.ts';

export type Route = readonly Dart[];

export interface Suggestion {
	/** `finish` ends the leg with the darts in hand; `setup` leaves a good score for the next visit. */
	kind: 'finish' | 'setup';
	route: Route;
	/** Score left after the route; 0 for a finish. */
	leaves: number;
}

/** Short label such as "T20", "D16", "Bull", "25" or "17". */
export function dartLabel(d: Dart): string {
	if (d.segment === 0) return 'Miss';
	if (d.segment === 25) return d.multiplier === 2 ? 'Bull' : '25';
	return (d.multiplier === 3 ? 'T' : d.multiplier === 2 ? 'D' : '') + d.segment;
}

function parseDart(label: string): Dart {
	if (label === 'Bull') return { segment: 25, multiplier: 2 };
	const multiplier = label[0] === 'T' ? 3 : label[0] === 'D' ? 2 : 1;
	return { segment: Number(multiplier > 1 ? label.slice(1) : label), multiplier };
}

/** The double a player likes to finish on, or null for none in particular. */
export type FavouriteDouble = 20 | 16 | null;

type Rule = keyof typeof NEXT_DART;
const parsed: Partial<Record<Rule, Dart[][]>> = {};

function table(rule: Rule): Dart[][] {
	return (parsed[rule] ??= NEXT_DART[rule].map((row) => row.split(' ').map(parseDart)));
}

/**
 * What to throw with `dartsLeft` darts (1-3) in hand, or null above 180, below 2 and for straight-out,
 * where any dart may finish. Each dart follows from the score the one before it leaves, so the rest of
 * a route does not change while the darts land as planned.
 */
export function suggest(
	remaining: number,
	dartsLeft: number,
	outRule: OutRule = 'double',
	favourite: FavouriteDouble = null
): Suggestion | null {
	if (outRule === 'straight' || !Number.isInteger(remaining) || remaining < 2) return null;
	const rows = table(favourite ? `${outRule}${favourite}` : outRule);
	const route: Dart[] = [];
	let left = remaining;
	for (let darts = Math.min(dartsLeft, 3); darts > 0 && left > 0; darts--) {
		const next = rows[darts - 1][left - 2];
		if (!next) return null;
		route.push(next);
		left -= dartPoints(next);
	}
	if (route.length === 0) return null;
	return { kind: left === 0 ? 'finish' : 'setup', route, leaves: left };
}

/** Route as text, e.g. "T20 T20 Bull". */
export function formatRoute(route: Route): string {
	return route.map(dartLabel).join(' ');
}
