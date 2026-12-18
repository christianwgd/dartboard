// Suggested finishing routes. The table is generated once from a preference order, not typed by hand:
// every route with at most three darts is enumerated and the cheapest wins (fewest darts first).
// A few well-known professional routes that the cost model cannot express are listed in OVERRIDES.
import type { Dart, OutRule } from './x01.ts';

export type Route = readonly Dart[];

const T = (n: number): Dart => ({ segment: n, multiplier: 3 });
const D = (n: number): Dart => ({ segment: n, multiplier: 2 });
const S = (n: number): Dart => ({ segment: n, multiplier: 1 });
const BULL = D(25);

/** Short label such as "T20", "D16", "Bull", "25" or "17". */
export function dartLabel(d: Dart): string {
	if (d.segment === 0) return 'Miss';
	if (d.segment === 25) return d.multiplier === 2 ? 'Bull' : '25';
	return (d.multiplier === 3 ? 'T' : d.multiplier === 2 ? 'D' : '') + d.segment;
}

// Preference order of finishing doubles (best first), the usual pro order.
const DOUBLE_ORDER = [20, 16, 8, 4, 2, 1, 18, 12, 10, 14, 6, 13, 5, 3, 7, 9, 11, 15, 17, 19];
const FINISH_COST = new Map<number, number>(DOUBLE_ORDER.map((n, i) => [n, i]));
FINISH_COST.set(25, 20); // the bull is a last resort as a finisher, but the only one for 170, 167, 164, 161

// Setup dart for a two-dart finish: a single is easiest (not the lowest ones), then a treble, then the bull.
function setupCost2(d: Dart): number {
	if (d.multiplier === 1) {
		if (d.segment === 25) return 1.5;
		return (20 - d.segment) * 0.1 + (d.segment <= 2 ? 0.5 : 0);
	}
	if (d.multiplier === 3) return 3 + (20 - d.segment) * 0.05;
	return 4; // bull
}

// First dart of a three-dart finish, in order of preference: the top trebles, the bull, then singles.
const FIRST_DARTS: Dart[] = [
	...Array.from({ length: 20 }, (_, i) => T(20 - i)),
	D(25),
	S(25),
	...Array.from({ length: 20 }, (_, i) => S(20 - i))
];

const SETUP_DARTS: Dart[] = [...FIRST_DARTS];

function finisherCost(d: Dart): number {
	const base = FINISH_COST.get(d.segment) ?? 30;
	return d.multiplier === 3 ? 40 + (20 - d.segment) * 0.1 + base * 0.01 : base;
}

function finishers(outRule: OutRule): Dart[] {
	const list: Dart[] = [];
	for (let n = 1; n <= 20; n++) list.push(D(n));
	list.push(BULL);
	if (outRule === 'master') for (let n = 1; n <= 20; n++) list.push(T(n));
	return list;
}

// Well-known professional routes that the cost model does not pick, double-out.
const OVERRIDES: Record<number, Route> = {
	48: [S(16), D(16)],
	51: [S(19), D(16)],
	56: [T(16), D(4)],
	61: [T(15), D(8)],
	66: [T(10), D(18)],
	72: [T(16), D(12)],
	75: [T(17), D(12)],
	80: [T(20), D(10)],
	82: [BULL, D(16)],
	84: [T(20), D(12)],
	90: [T(20), D(15)]
};

// Three-dart routes that differ from "first dart, then the two-dart route of the rest".
const OVERRIDES3: Record<number, Route> = {
	130: [T(20), S(20), BULL],
	142: [T(20), T(14), D(20)],
	150: [T(20), T(18), D(18)]
};

type Table = Map<number, Route[]>; // remaining -> best route using exactly 1, 2, 3 darts (index 0..2)

function build(outRule: OutRule): Table {
	const best: ({ route: Route; cost: number } | undefined)[][] = [];
	const consider = (n: number, count: number, route: Route, cost: number) => {
		const row = (best[n] ??= []);
		const cur = row[count - 1];
		if (!cur || cost < cur.cost) row[count - 1] = { route, cost };
	};
	for (const f of finishers(outRule)) {
		const fPoints = f.segment * f.multiplier;
		const fCost = finisherCost(f);
		consider(fPoints, 1, [f], fCost);
		for (const a of SETUP_DARTS) {
			consider(a.segment * a.multiplier + fPoints, 2, [a, f], setupCost2(a) + fCost);
		}
	}
	const table: Table = new Map();
	const maxPoints = outRule === 'master' ? 180 : 170;
	for (let n = 2; n <= maxPoints; n++) {
		const row = best[n] ?? [];
		table.set(n, [row[0]?.route ?? [], row[1]?.route ?? [], []]);
	}
	if (outRule === 'double') {
		for (const [n, route] of Object.entries(OVERRIDES)) {
			table.get(Number(n))![route.length - 1] = route;
		}
	}
	// Three darts: the first dart in preference order that leaves a two-dart finish.
	for (let n = 2; n <= maxPoints; n++) {
		for (const a of FIRST_DARTS) {
			const rest = table.get(n - a.segment * a.multiplier)?.[1];
			if (rest && rest.length > 0) {
				table.get(n)![2] = [a, ...rest];
				break;
			}
		}
	}
	if (outRule === 'double') {
		for (const [n, route] of Object.entries(OVERRIDES3)) table.get(Number(n))![2] = route;
	}
	return table;
}

const TABLES: Partial<Record<OutRule, Table>> = {};

/**
 * Suggested finish for `remaining` with `dartsLeft` darts (1-3) in hand, or null when there is none
 * (bogey numbers, too high for the darts left, or straight-out where any dart finishes).
 * Uses the fewest darts possible, so with three darts left a two-dart route is preferred.
 */
export function checkoutRoute(
	remaining: number,
	dartsLeft: number,
	outRule: OutRule = 'double'
): Route | null {
	if (outRule === 'straight' || !Number.isInteger(remaining) || remaining < 2) return null;
	const table = (TABLES[outRule] ??= build(outRule));
	const row = table.get(remaining);
	if (!row) return null;
	for (let count = 1; count <= Math.min(dartsLeft, 3); count++) {
		if (row[count - 1].length > 0) return row[count - 1];
	}
	return null;
}

/** Route as text, e.g. "T20 T20 Bull". */
export function formatRoute(route: Route): string {
	return route.map(dartLabel).join(' ');
}
