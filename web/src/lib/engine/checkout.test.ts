import { describe, expect, it } from 'vitest';
import { formatRoute, suggest } from './checkout.ts';
import type { OutRule } from './x01.ts';

/** The finishing route, or null when there is only a setup. */
const checkoutRoute = (n: number, darts: number, out: OutRule = 'double') => {
	const s = suggest(n, darts, out);
	return s?.kind === 'finish' ? s.route : null;
};

const route = (n: number, darts = 3, out: 'double' | 'master' = 'double') => {
	const r = checkoutRoute(n, darts, out);
	return r ? formatRoute(r) : null;
};
const sum = (r: readonly { segment: number; multiplier: number }[]) =>
	r.reduce((a, d) => a + d.segment * d.multiplier, 0);

const BOGEYS = [159, 162, 163, 165, 166, 168, 169];

describe('double-out routes for every value', () => {
	for (let n = 2; n <= 170; n++) {
		it(`${n} with 3 darts`, () => {
			const r = checkoutRoute(n, 3);
			if (BOGEYS.includes(n)) {
				expect(r).toBeNull();
				return;
			}
			expect(r).not.toBeNull();
			expect(sum(r!)).toBe(n);
			expect(r!.length).toBeLessThanOrEqual(3);
			expect(r!.at(-1)!.multiplier).toBe(2);
		});
	}
	it('has no route above 170 or below 2', () => {
		for (const n of [171, 180, 0, 1, -5, 2.5]) expect(checkoutRoute(n, 3)).toBeNull();
	});
});

describe('dart limits', () => {
	it('one dart: only doubles and the bull', () => {
		for (let n = 2; n <= 60; n++) {
			const r = checkoutRoute(n, 1);
			const finishable = (n % 2 === 0 && n <= 40) || n === 50;
			expect(r !== null).toBe(finishable);
			if (r) expect(r).toHaveLength(1);
		}
	});
	it('two darts: highest finish is 110, with the known gaps', () => {
		for (let n = 2; n <= 170; n++) {
			const r = checkoutRoute(n, 2);
			if (n > 110) expect(r).toBeNull();
			else if (r) expect(r.length).toBeLessThanOrEqual(2);
		}
		for (const n of [99, 102, 103, 105, 106, 108, 109]) {
			expect(checkoutRoute(n, 2)).toBeNull();
		}
		for (const n of [110, 107, 104, 101, 100, 98, 97, 96]) {
			expect(checkoutRoute(n, 2)).not.toBeNull();
		}
	});
});

describe('well-known routes', () => {
	it.each([
		[170, 'T20 T20 Bull'],
		[167, 'T20 T19 Bull'],
		[164, 'T20 T18 Bull'],
		[161, 'T20 T17 Bull'],
		[160, 'T20 T20 D20'],
		[157, 'T20 T19 D20'],
		[150, 'T20 T18 D18'],
		[142, 'T20 T14 D20'],
		[141, 'T20 T19 D12'],
		[140, 'T20 T20 D10'],
		[139, 'T19 T14 D20'],
		[132, 'T20 T16 D12'],
		[129, 'T19 T16 D12'],
		[126, 'T19 T19 D6'],
		[125, 'Bull T17 D12'],
		[121, 'T20 T11 D14'],
		[120, 'T20 20 D20'],
		[118, 'T20 18 D20'],
		[116, 'T19 19 D20'],
		[113, 'T19 16 D20'],
		[101, 'T20 9 D16'],
		[100, 'T20 D20'],
		[99, 'T19 10 D16'],
		[97, 'T19 D20'],
		[96, 'T20 D18'],
		[90, 'T20 D15'],
		[84, 'T20 D12'],
		[82, 'Bull D16'],
		[80, 'T20 D10'],
		[76, 'T20 D8'],
		[70, 'T18 D8'],
		[66, 'T10 D18'],
		[65, '25 D20'],
		[61, 'T15 D8'],
		[60, '20 D20'],
		[57, '17 D20'],
		[46, '6 D20'],
		[40, 'D20'],
		[32, 'D16'],
		[2, 'D1']
	])('%i is %s', (n, expected) => {
		expect(route(n)).toBe(expected);
	});
	it('bogey numbers with three darts', () => {
		for (const n of BOGEYS) expect(route(n)).toBeNull();
	});
	it('with fewer darts left the route shortens or disappears', () => {
		expect(route(170, 2)).toBeNull();
		expect(route(110, 2)).toBe('T20 Bull');
		expect(route(50, 1)).toBe('Bull');
		expect(route(41, 1)).toBeNull();
		expect(route(41, 2)).toBe('9 D16');
		expect(route(101, 2)).toBe('T17 Bull');
	});
});

describe('master-out', () => {
	it('allows trebles as the last dart', () => {
		expect(route(60, 1, 'master')).toBe('T20');
		expect(route(57, 1, 'master')).toBe('T19');
		expect(route(180, 3, 'master')).toBe('T20 T20 T20');
		expect(route(3, 1, 'master')).toBe('T1');
	});
	it('prefers doubles when both work', () => {
		expect(route(40, 1, 'master')).toBe('D20');
		for (let n = 4; n <= 40; n += 2) {
			// 6 is the exception: a single 2 leaves 4, a single 3 leaves 3.
			expect(route(n, 1, 'master')).toBe(n === 6 ? 'T2' : `D${n / 2}`);
		}
	});
	it('every route sums to the value and ends on a double or treble', () => {
		let found = 0;
		for (let n = 2; n <= 180; n++) {
			const r = checkoutRoute(n, 3, 'master');
			if (!r) continue;
			found++;
			expect(sum(r)).toBe(n);
			expect(r.at(-1)!.multiplier).toBeGreaterThanOrEqual(2);
		}
		expect(found).toBeGreaterThan(165);
	});
	it('has no route for 179 and none for straight-out', () => {
		expect(checkoutRoute(179, 3, 'master')).toBeNull();
		expect(checkoutRoute(40, 3, 'straight')).toBeNull();
	});
});

describe('setups', () => {
	const setup = (n: number, darts: number) => {
		const r = suggest(n, darts);
		return r?.kind === 'setup' ? `${formatRoute(r.route)} leaves ${r.leaves}` : null;
	};
	it.each([
		[59, 1, '19 leaves 40'],
		[41, 1, '9 leaves 32'],
		[60, 1, '20 leaves 40'],
		[72, 1, 'T16 leaves 24'],
		[5, 1, '1 leaves 4'],
		[3, 1, '1 leaves 2'],
		[99, 2, 'T19 10 leaves 32'],
		[120, 2, 'T20 20 leaves 40'],
		[169, 3, 'T20 T20 9 leaves 40'],
		[65, 1, '25 leaves 40']
	])('%i with %i darts: %s', (n, darts, expected) => {
		expect(setup(n, darts)).toBe(expected);
	});

	it.each(['double', 'master'] as const)(
		'always has an answer up to 180 that never leaves 1 (%s out)',
		(rule) => {
			for (const darts of [1, 2, 3]) {
				for (let n = 2; n <= 180; n++) {
					const s = suggest(n, darts, rule)!;
					expect(s.leaves).toBe(n - sum(s.route));
					expect(s.kind === 'finish').toBe(s.leaves === 0);
					if (s.kind === 'setup') {
						expect(s.leaves).toBeGreaterThanOrEqual(2);
						expect(s.route).toHaveLength(darts);
					}
				}
			}
		}
	);
	it('leaves a score that can be finished next visit', () => {
		for (let n = 2; n <= 180; n++) {
			const s = suggest(n, 1)!;
			if (s.kind === 'setup') expect(BOGEYS).not.toContain(s.leaves);
		}
	});
});

describe('favourite double', () => {
	const text = (n: number, darts: number, favourite: 20 | 16 | null) =>
		formatRoute(suggest(n, darts, 'double', favourite)!.route);

	it.each([
		[43, '3 D20', '11 D16'],
		[45, '5 D20', '13 D16'],
		[52, '12 D20', '20 D16'],
		[112, 'T20 12 D20', 'T20 20 D16'],
		// Nothing about as good ends on the favourite, so the usual way stays.
		[36, 'D18', 'D18'],
		[72, 'T16 D12', 'T16 D12'],
		[170, 'T20 T20 Bull', 'T20 T20 Bull']
	])('%i is %s or %s', (n, twenty, sixteen) => {
		expect(text(n, 3, 20)).toBe(twenty);
		expect(text(n, 3, 16)).toBe(sixteen);
	});

	it.each(['double', 'master'] as const)('only changes routes to reach it (%s out)', (rule) => {
		for (const favourite of [20, 16] as const) {
			for (const darts of [1, 2, 3]) {
				for (let n = 2; n <= 180; n++) {
					const usual = suggest(n, darts, rule)!;
					const mine = suggest(n, darts, rule, favourite)!;
					expect(mine.kind).toBe(usual.kind);
					expect(sum(mine.route) + mine.leaves).toBe(n);
					if (formatRoute(mine.route) === formatRoute(usual.route)) continue;
					const last = mine.route.at(-1)!;
					if (mine.kind === 'setup') expect(mine.leaves).toBe(favourite * 2);
					else expect(last).toEqual({ segment: favourite, multiplier: 2 });
				}
			}
		}
	});

	it('names the same dart up to 60 whatever is in hand', () => {
		for (const favourite of [null, 20, 16] as const) {
			for (let n = 41; n <= 60; n++) {
				const first = [1, 2, 3].map((darts) => text(n, darts, favourite).split(' ')[0]);
				if (n === 50) first.shift(); // one dart: the bull finishes
				expect(new Set(first).size, `${n}`).toBe(1);
			}
		}
	});
});

describe('after each dart', () => {
	it('the rest of the route stays the same while the darts land', () => {
		for (let n = 2; n <= 180; n++) {
			const [first, ...rest] = suggest(n, 3)!.route;
			const left = n - sum([first]);
			if (left > 0) expect(formatRoute(suggest(left, 2)!.route)).toBe(formatRoute(rest));
		}
	});
	it('keeps the finish of 116 alive when the treble is missed', () => {
		expect(route(116 - 19, 2)).toBe('T19 D20');
		expect(route(116 - 57, 2)).toBe('19 D20');
	});
});
