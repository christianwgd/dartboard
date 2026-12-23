import { describe, expect, it } from 'vitest';
import { compareHits, fmtShare, hitMap } from './hitmap.ts';

const h = (segment: number, multiplier: number, n: number) => ({ segment, multiplier, n });

describe('hitMap', () => {
	it('ranks fields and shares them out over all darts, misses included', () => {
		const map = hitMap([h(0, 0, 50), h(19, 3, 4), h(20, 1, 36), h(25, 2, 1), h(16, 2, 9)]);
		expect(map.total).toBe(100);
		expect(map.spots.map((s) => [s.label, s.share])).toEqual([
			['20', 36],
			['D16', 9],
			['T19', 4],
			['Bull', 1]
		]);
		expect(map.kinds.map((k) => [k.label, k.share])).toEqual([
			['Trebles', 4],
			['Doubles', 9],
			['Bulls', 1],
			['Misses', 50]
		]);
	});

	it('heats the most hit field fully and a rare one a little', () => {
		const [most, rare] = hitMap([h(20, 1, 400), h(1, 1, 4)]).spots;
		expect(most.heat).toBe(1);
		expect(rare.heat).toBeCloseTo(0.1);
	});

	it('copes with no darts and with only misses', () => {
		expect(hitMap([])).toMatchObject({ total: 0, spots: [] });
		expect(hitMap([h(0, 0, 3)])).toMatchObject({ total: 3, spots: [] });
	});

	it('does not round a rare hit down to nothing', () => {
		expect([0, 0.2, 1, 12.6].map(fmtShare)).toEqual(['0%', '<1%', '1%', '13%']);
	});
});

describe('compareHits', () => {
	it('colours by share, so the number of darts does not matter', () => {
		const c = compareHits([h(20, 1, 40), h(0, 0, 60)], [h(20, 1, 1), h(19, 3, 1), h(0, 0, 8)]);
		expect(c.a.spots[0].heat).toBe(1);
		expect(c.b.spots.map((s) => s.heat)).toEqual([Math.sqrt(0.25), Math.sqrt(0.25)]);
	});

	it('lists the fields either of them hits most, with both shares', () => {
		const c = compareHits(
			[h(20, 1, 50), h(1, 1, 30), h(5, 1, 20)],
			[h(19, 1, 60), h(20, 1, 30), h(7, 1, 10)],
			3
		);
		expect(c.top).toEqual([
			{ label: '19', a: 0, b: 60 },
			{ label: '20', a: 50, b: 30 },
			{ label: '1', a: 30, b: 0 }
		]);
		expect(c.kinds.map((k) => k.label)).toEqual(['Trebles', 'Doubles', 'Bulls', 'Misses']);
	});

	it('copes with a player who only missed', () => {
		const c = compareHits([h(0, 0, 3)], [h(20, 1, 3)]);
		expect(c.a.spots).toEqual([]);
		expect(c.b.spots[0].heat).toBe(1);
	});
});
