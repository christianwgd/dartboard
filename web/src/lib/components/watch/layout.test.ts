import { describe, expect, it } from 'vitest';
import { layout } from './layout.ts';

const SCREENS = [
	[320, 464],
	[390, 740],
	[667, 271],
	[844, 286],
	[768, 825],
	[1024, 605],
	[1280, 563],
	[1920, 873],
	[3840, 1954]
];

describe('the watch page layout', () => {
	it.each(SCREENS)('seats everyone in %i x %i', (w, h) => {
		for (let seats = 1; seats <= 8; seats++) {
			for (const want of [true, false]) {
				const { cols, rows, board, figure } = layout(w, h, seats, 3, want);
				expect(cols * rows).toBeGreaterThanOrEqual(seats);
				expect(board).toBeLessThanOrEqual(Math.min(w, h));
				expect(figure).toBeGreaterThanOrEqual(24);
				if (!want) expect(board).toBe(0);
			}
		}
	});

	it('shows the board to two players on a TV, a tablet and a phone', () => {
		for (const [w, h] of [
			[1920, 873],
			[1024, 605],
			[390, 740]
		]) {
			expect(layout(w, h, 2, 3, true).board).toBeGreaterThan(Math.min(w, h) * 0.5);
		}
	});

	it('gives the room to the scores when a phone shows many players', () => {
		expect(layout(667, 271, 8, 3, true).board).toBe(0);
	});
});
