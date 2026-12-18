import { describe, expect, it } from 'vitest';
import { checkoutRoute, formatRoute } from './checkout.ts';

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
	it('prefers the shortest route', () => {
		expect(route(40, 3)).toBe('D20');
		expect(route(100, 3)).toBe('T20 D20');
		expect(route(100, 2)).toBe('T20 D20');
		expect(route(100, 1)).toBeNull();
	});
});

describe('well-known routes', () => {
	it.each([
		[170, 'T20 T20 Bull'],
		[167, 'T20 T19 Bull'],
		[164, 'T20 T18 Bull'],
		[161, 'T20 T17 Bull'],
		[160, 'T20 T20 D20'],
		[158, 'T20 T20 D19'],
		[156, 'T20 T20 D18'],
		[152, 'T20 T20 D16'],
		[150, 'T20 T18 D18'],
		[140, 'T20 T20 D10'],
		[120, 'T20 20 D20'],
		[110, 'T20 Bull'],
		[107, 'T19 Bull'],
		[100, 'T20 D20'],
		[98, 'T20 D19'],
		[97, 'T19 D20'],
		[96, 'T20 D18'],
		[90, 'T20 D15'],
		[84, 'T20 D12'],
		[82, 'Bull D16'],
		[80, 'T20 D10'],
		[76, 'T12 D20'],
		[66, 'T10 D18'],
		[60, '20 D20'],
		[57, '17 D20'],
		[50, 'Bull'],
		[40, 'D20'],
		[36, 'D18'],
		[32, 'D16'],
		[16, 'D8'],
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
		expect(route(6, 1, 'master')).toBe('D3');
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
