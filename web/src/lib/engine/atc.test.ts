import { describe, expect, it } from 'vitest';
import vectors from '../../../../shared/atc-vectors.json';
import { applyAtcTurn, atcTarget, type Advance, type AtcConfig } from './atc.ts';
import { addDart, replay, undo, type Turn } from './match.ts';
import type { Dart } from './x01.ts';

const darts = (list: number[][]): Dart[] =>
	list.map(([segment, multiplier]) => ({ segment, multiplier }));
const rules = (game: { advance: string; bull: boolean }) => ({
	advance: game.advance as Advance,
	bull: game.bull
});

describe('shared turns of Around the Clock', () => {
	it.each(vectors.turns)('$name', (game) => {
		expect(applyAtcTurn(game.left, rules(game), darts(game.darts))).toEqual({
			left: game.after,
			hits: game.hits,
			moved: game.left - game.after
		});
	});

	it.each(vectors.errors)('rejects: $name', (game) => {
		expect(() => applyAtcTurn(game.left, rules(game), darts(game.darts))).toThrow();
	});

	it('knows the next number', () => {
		expect([21, 2, 1, 0].map((left) => atcTarget({ bull: true }, left))).toEqual([1, 20, 25, null]);
		expect([20, 1, 0].map((left) => atcTarget({ bull: false }, left))).toEqual([1, 20, null]);
	});
});

describe('a match of Around the Clock', () => {
	const config: AtcConfig = { advance: 'multiplier', bull: false, legsToWin: 2, setsToWin: null };
	const turn = (...list: number[][]): Turn => ({ darts: darts(list) });
	const miss = turn([0, 0], [0, 0], [0, 0]);
	const leg = [
		turn([1, 3], [4, 3], [7, 3]),
		miss,
		turn([10, 3], [13, 3], [16, 3]),
		miss,
		turn([19, 2])
	];

	it('shows what is left, the hit rate and the darts in progress', () => {
		const view = replay(config, 2, [turn([1, 3], [0, 0], [0, 0])], { darts: darts([[1, 1]]) });
		expect(view.seats[0]).toMatchObject({ remaining: 17, liveRemaining: 17, darts: 3 });
		expect(view.seats[0].average).toBeCloseTo(100 / 3);
		expect(view.seats[1]).toMatchObject({ remaining: 20, liveRemaining: 19 });
		expect(view).toMatchObject({ currentSeat: 1, dartsInHand: 2, turnMarks: 1 });
	});

	it('ends the turn with the last number, and the next leg starts with the other player', () => {
		const before = replay(config, 2, leg.slice(0, 4));
		expect(addDart(before, { segment: 19, multiplier: 2 }).ended).toBe('checkout');
		const after = replay(config, 2, leg);
		expect(after).toMatchObject({ lastLegWinner: 0, legIndex: 1, currentSeat: 1, winner: null });
		expect(after.seats.map((s) => s.remaining)).toEqual([20, 20]);
		expect(replay(config, 2, undo(leg).turns)).toEqual(before);
	});

	it('takes no totals', () => {
		expect(() => replay(config, 2, [{ total: 3 }])).toThrow();
	});
});
