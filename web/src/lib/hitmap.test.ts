import { describe, expect, it } from 'vitest';
import { fmtShare, hitMap } from './hitmap.ts';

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
