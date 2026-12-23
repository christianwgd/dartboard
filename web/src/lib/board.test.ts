import { describe, expect, it } from 'vitest';
import type { Dart } from '#lib/engine/x01.ts';
import { field, ORDER, R, spot, whole } from './board.ts';

const d = (segment: number, multiplier: number): Dart => ({ segment, multiplier });

/** Reads a position back into a field, the way a real board scores it. */
function score({ x, y }: { x: number; y: number }): Dart {
	const r = Math.hypot(x, y);
	if (r < R.bull) return d(25, 2);
	if (r < R.outer) return d(25, 1);
	if (r > R.doubleOut) return d(0, 0);
	const degrees = (Math.atan2(x, -y) * 180) / Math.PI;
	const segment = ORDER[Math.round((degrees + 360) / 18) % 20];
	if (r > R.doubleIn) return d(segment, 2);
	return d(segment, r > R.trebleIn && r < R.trebleOut ? 3 : 1);
}

const every = [...ORDER.flatMap((n) => [1, 2, 3].map((m) => d(n, m))), d(25, 1), d(25, 2), d(0, 0)];

describe('the drawn board', () => {
	it.each(every)('stands up to three darts inside $segment x $multiplier', (dart) => {
		const spots = [0, 1, 2].map((nth) => spot(dart, nth));
		for (const s of spots) expect(score(s)).toEqual(dart);
		expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(3);
	});

	it('gives every field its own outline and a miss none', () => {
		const paths = every.map(field);
		expect(paths.at(-1)).toBeNull();
		expect(new Set(paths).size).toBe(63);
	});

	it('has 20 at the top, 6 right, 3 at the bottom and 11 left', () => {
		expect([0, 5, 10, 15].map((i) => ORDER[i])).toEqual([20, 6, 3, 11]);
	});
});

describe('the number to aim at', () => {
	it('is the whole wedge or bull, or only its double', () => {
		expect(whole(20, true)).toBe(field(d(20, 2)));
		expect(whole(25, true)).toBe(field(d(25, 2)));
		expect(whole(25)).toContain(`A${R.outer} ${R.outer}`);
		expect(whole(20)).toContain(`A${R.doubleOut} ${R.doubleOut}`);
	});
});
