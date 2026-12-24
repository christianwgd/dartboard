import { expect, it } from 'vitest';
import { bestOf, outAt, title, weakDouble } from './view.ts';

const rate = (number: number, hits: number, darts: number) => ({ number, hits, darts });

it('points out a double that clearly lags behind', () => {
	const strong = [rate(20, 20, 50), rate(8, 10, 25)];
	expect(weakDouble([...strong, rate(16, 3, 30)])?.number).toBe(16);
	expect(weakDouble([...strong, rate(16, 11, 30)])).toBeNull();
});

it('does not judge by a handful of darts', () => {
	expect(weakDouble([rate(20, 20, 50), rate(3, 0, 6)])).toBeNull();
	expect(weakDouble([rate(20, 0, 40)])).toBeNull();
	expect(weakDouble([])).toBeNull();
});

it("tells how far Bob's 27 went", () => {
	expect([outAt(0, 15), outAt(0, 63), outAt(371, 63)]).toEqual(['D5', 'Bull', null]);
});

it('names the games', () => {
	expect(title('number', 'D25')).toBe('100 darts at Bull');
	expect(title('checkout', '80')).toBe('Checkouts 41-80');
	expect(bestOf([])).toBeNull();
});
