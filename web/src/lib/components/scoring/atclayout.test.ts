import { describe, expect, it } from 'vitest';
import { atcLayout } from './atclayout.ts';

describe('the scoreboard of Around the Clock', () => {
	const rooms = [
		[320, 220],
		[375, 420],
		[430, 480],
		[400, 260],
		[620, 600],
		[1024, 420],
		[960, 900],
		[1920, 900]
	];
	const cases = rooms.flatMap(([w, h]) => [1, 2, 3, 4, 6, 8].map((n) => [w, h, n] as const));

	it.each(cases)('fits %i by %i with %i players', (w, h, seats) => {
		const fit = atcLayout(w, h, seats);
		expect(fit.cols * fit.rows).toBeGreaterThanOrEqual(seats);
		const panel = { w: w / fit.cols, h: h / fit.rows };
		const wide = fit.figure * 1.25 + fit.unit * 2;
		expect(wide).toBeLessThanOrEqual(panel.w + 0.01);
		const text = fit.unit * (1.8 + 1.6 * fit.lines);
		const chrome = fit.unit * 1.4 + Math.max(5, fit.unit * 0.55);
		const high = fit.flat ? Math.max(text, fit.figure) : text + fit.figure;
		expect(high + chrome).toBeLessThanOrEqual(panel.h + 1);
		expect(fit.figure).toBeGreaterThanOrEqual(16);
	});

	it('stacks two players on a tall screen and puts them side by side on a wide one', () => {
		expect(atcLayout(420, 800, 2)).toMatchObject({ cols: 1, rows: 2 });
		expect(atcLayout(1800, 800, 2)).toMatchObject({ cols: 2, rows: 1 });
	});
});
