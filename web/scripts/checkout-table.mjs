// Writes src/lib/engine/checkout-table.ts: the dart to throw next for every score up to 180, every
// number of darts in hand and both finishing rules that end on a ring. Run `pnpm checkout:gen`.
//
// How a dart is chosen:
//  1. A model of a good player (throws scatter around the aim, see SPREAD) gives the number of visits
//     it takes on average to finish from any score. Every target is judged by all the places the dart
//     may land, so a treble whose single still leaves a finish beats one whose single does not.
//     The method follows Haugh & Wang, "Play Like the Pros?" (arXiv 2011.11031), without an opponent.
//  2. While a finish is possible with the darts in hand, only darts that keep it possible count.
//  3. Among darts that are practically equal, the one on published checkout charts wins, because
//     players know it. checkout-charts.json holds how often four charts name each first dart.
//     Up to 60 the same dart is named whatever is in hand, so the plan does not change mid-turn.
//  4. For a player with a favourite double, a dart whose route ends on that double (or leaves it for
//     the next visit) wins when it costs hardly more than the usual one. Above 60 a finish has to start
//     with a dart from the charts.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAX = 180;
/** Standard deviation in mm: about 37% on a treble and 38% on a double. */
const SPREAD = 8;
const FAVOURITES = [20, 16];
/** Up to 60 a single leaves a double, so the routes are close and a familiar one may cost a bit more. */
const LOW = 0.04;
/** Extra visits a route to the favourite double may cost above 60. */
const FAVOURITE = 0.025;
/** Extra visits a dart may cost when most charts name it, and when only some do. */
const WELL_KNOWN = 0.035;
const KNOWN = 0.02;
/** The bull is hard to read as a setup; it has to be clearly better, unless the 25 leaves 40. */
const BULL_SETUP = 0.05;
/** Nobody starts on a double when a treble does the same job. */
const DOUBLE_FIRST = 0.06;

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Board radii in mm: bull, 25, treble ring, double ring.
const R = { bull: 6.35, outer: 15.9, treble: [99, 107], double: [162, 170] };

function hit(x, y) {
	const r = Math.hypot(x, y);
	if (r < R.bull) return [25, 2];
	if (r < R.outer) return [25, 1];
	if (r > R.double[1]) return [0, 0];
	const angle = ((Math.atan2(x, y) * 180) / Math.PI + 369) % 360;
	const ring = r >= R.double[0] ? 2 : r >= R.treble[0] && r < R.treble[1] ? 3 : 1;
	return [ORDER[Math.floor(angle / 18)], ring];
}

/** Evenly likely offsets of a standard normal distribution. */
function normalSteps(n) {
	const cdf = (z) => {
		let sum = z;
		let term = z;
		for (let i = 1; i < 120; i++) sum += term *= (z * z) / (2 * i + 1);
		return 0.5 + (sum * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI);
	};
	return Array.from({ length: n }, (_, i) => {
		let [lo, hi] = [-5, 5];
		for (let k = 0; k < 50; k++) {
			const mid = (lo + hi) / 2;
			if (cdf(mid) < (i + 0.5) / n) lo = mid;
			else hi = mid;
		}
		return lo;
	});
}

const points = (d) => d.segment * d.multiplier;
const label = (d) =>
	d.segment === 25
		? d.multiplier === 2
			? 'Bull'
			: '25'
		: ['', '', 'D', 'T'][d.multiplier] + d.segment;

function pointsOf(name) {
	if (name === 'Bull') return 50;
	const times = { D: 2, T: 3 }[name[0]];
	return times ? times * Number(name.slice(1)) : Number(name);
}

function targets() {
	const list = [];
	ORDER.forEach((segment, i) => {
		const a = (i * 18 * Math.PI) / 180;
		for (const [multiplier, r] of [
			[1, 134.5],
			[3, 103],
			[2, 166]
		]) {
			list.push({ segment, multiplier, x: r * Math.sin(a), y: r * Math.cos(a) });
		}
	});
	// One aim, two intentions: the 25 is what usually happens.
	for (const multiplier of [2, 1]) list.push({ segment: 25, multiplier, x: 0, y: 0 });
	const steps = normalSteps(61);
	for (const t of list) {
		const chance = new Map();
		for (const u of steps) {
			for (const v of steps) {
				const [n, m] = hit(t.x + u * SPREAD, t.y + v * SPREAD);
				const key = n * m * 4 + m;
				chance.set(key, (chance.get(key) ?? 0) + 1 / steps.length ** 2);
			}
		}
		t.outcomes = [...chance].map(([key, p]) => [key >> 2, key & 3, p]);
	}
	return list;
}

const TARGETS = targets();

function generate(outRule, charts, favourite) {
	const ends = (m) => m === 2 || (outRule === 'master' && m === 3);
	const visits = [0, 0];

	/** Average visits from here when aiming at `t`; a bust goes back to the visit's first score. */
	function cost(t, score, darts, start, best) {
		let sum = 0;
		for (const [value, m, p] of t.outcomes) {
			const left = score - value;
			if (left === 0 && ends(m)) sum += p;
			else if (left < 2) sum += p * (1 + start);
			else sum += p * (darts === 1 ? 1 + (visits[left] ?? start) : best(left, darts - 1));
		}
		return sum;
	}
	function solver(start) {
		const memo = new Map();
		const best = (score, darts) => {
			const key = score * 4 + darts;
			if (!memo.has(key)) {
				memo.set(key, Math.min(...TARGETS.map((t) => cost(t, score, darts, start, best))));
			}
			return memo.get(key);
		};
		return best;
	}
	for (let s = 2; s <= MAX; s++) {
		let value = s > 2 ? visits[s - 1] : 8;
		for (let i = 0; i < 80; i++) {
			const next = solver(value)(s, 3);
			const done = Math.abs(next - value) < 1e-7;
			value = next;
			if (done) break;
		}
		visits[s] = value;
	}

	const finishable = [new Set([0])];
	for (let darts = 1; darts <= 3; darts++) {
		const set = new Set();
		for (let s = 2; s <= MAX; s++) {
			const ok = TARGETS.some((t) => {
				const left = s - points(t);
				return left === 0
					? ends(t.multiplier)
					: left > 1 && darts > 1 && finishable[darts - 1].has(left);
			});
			if (ok) set.add(s);
		}
		finishable.push(set);
	}

	const rows = [];
	/** The score the last dart of the visit is aimed from when it finishes, else what the visit leaves. */
	function endsOn(dart, darts, table) {
		let left = dart.left;
		for (let d = darts - 1; d > 0; d--) {
			const next = table[d - 1][left - 2];
			const value = pointsOf(next);
			if (value === left) return next.startsWith('D') ? left : 0;
			left -= value;
		}
		return left;
	}
	for (let darts = 1; darts <= 3; darts++) {
		const row = [];
		for (let s = 2; s <= MAX; s++) {
			const start = Math.min(MAX, s + (3 - darts) * 20);
			const best = solver(visits[start]);
			const finish = finishable[darts].has(s);
			const list = TARGETS.filter((t) => {
				const left = s - points(t);
				if (left === 0) return ends(t.multiplier);
				if (left < 2) return false;
				return !finish || (darts > 1 && finishable[darts - 1].has(left));
			}).map((t) => {
				const left = s - points(t);
				const outer40 = t.multiplier === 1 && left === 40;
				const bullSetup = t.segment === 25 && !finish && !outer40 ? BULL_SETUP : 0;
				const doubleFirst = t.multiplier === 2 && t.segment < 25 && left > 0 ? DOUBLE_FIRST : 0;
				// What the dart leaves when it lands only separates the two meanings of the bull.
				const then = left === 0 ? 0 : darts === 1 ? visits[left] : best(left, darts - 1);
				return {
					name: label(t),
					left,
					single: t.multiplier === 1,
					cost: cost(t, s, darts, visits[start], best) + bullSetup + doubleFirst + then * 1e-6
				};
			});
			list.sort((a, b) => a.cost - b.cost);
			let pick = list[0];
			const low = s > 40 && s <= 60 && !(darts === 1 && finish);
			const named = Object.entries((low ? charts[3]?.[s] : finish && charts[darts]?.[s]) || {});
			const within = (name, limit) =>
				list.find(
					(c) =>
						c.name === name &&
						c.cost - list[0].cost <= limit &&
						// A single that leaves a double beats any treble.
						!(low && list[0].single && !c.single)
				);
			const wellKnown = named.find(
				([name, share]) => share >= 0.6 && within(name, low ? LOW : WELL_KNOWN)
			);
			if (wellKnown) pick = within(wellKnown[0], low ? LOW : WELL_KNOWN);
			else if (!named.some(([name]) => name === pick.name)) {
				const known = named.find(([name]) => within(name, KNOWN));
				if (known) pick = within(known[0], KNOWN);
			}
			if (favourite && !(finish && pick.left === 0)) {
				const limit = s <= 60 ? LOW : FAVOURITE;
				const familiar = (c) =>
					s <= 60 || (finish ? charts[darts]?.[s]?.[c.name] : c.name !== 'Bull' && c.name !== '25');
				const toFavourite = (c) => familiar(c) && endsOn(c, darts, rows) === favourite * 2;
				if (endsOn(pick, darts, rows) !== favourite * 2) {
					pick =
						list.find(
							(c) => c.cost - Math.min(pick.cost, list[0].cost) <= limit && toFavourite(c)
						) ?? pick;
				}
			}
			row.push(pick.name);
		}
		rows.push(row);
	}
	return rows;
}

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const charts = JSON.parse(readFileSync(here('./checkout-charts.json'), 'utf8'));

/** Lines of about 90 characters, so a change shows up as a readable diff. */
function lines(row) {
	const out = [''];
	for (const name of row) {
		if (out.at(-1).length + name.length > 90) out.push('');
		out[out.length - 1] += `${name} `;
	}
	return out
		.map((l) => `\t\t\t'${l}'`)
		.join(' +\n')
		.replace(/ '$/, "'");
}
const tables = {};
for (const [rule, known] of [
	['double', charts],
	['master', {}]
]) {
	tables[rule] = generate(rule, known);
	for (const n of FAVOURITES) tables[rule + n] = generate(rule, known, n);
}
const body = Object.entries(tables)
	.map(
		([rule, rows]) =>
			`\t${rule}: [\n${rows.map((r) => `\t\t(\n${lines(r)}\n\t\t)`).join(',\n')}\n\t]`
	)
	.join(',\n');
const text = `// Generated by scripts/checkout-table.mjs (pnpm checkout:gen). Do not edit.
// The dart to throw next: one list per number of darts in hand (1, 2, 3), for the scores 2 to ${MAX}.
// double20 is double-out for a player whose favourite double is D20, and so on.
export const NEXT_DART = {
${body}
} as const;
`;
writeFileSync(process.argv[2] ?? here('../src/lib/engine/checkout-table.ts'), text);
