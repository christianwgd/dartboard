import { describe, expect, it } from 'vitest';
import vectors from '../../../../shared/cricket-vectors.json';
import { applyCricketTurn, newLeg, playLeg, type Scoring } from './cricket.ts';
import type { Dart } from './x01.ts';

const darts = (turns: number[][][]): Dart[][] =>
	turns.map((t) => t.map(([segment, multiplier]) => ({ segment, multiplier })));

describe('shared cricket games', () => {
	it.each(vectors.games)(
		'$name',
		({ scoring, seats, turns, marks, points, winner, counted, scored }) => {
			const results = playLeg({ scoring: scoring as Scoring }, seats, darts(turns));
			expect(results.at(-1)!.state).toEqual({ marks, points, winner });
			expect(results.map((r) => r.marks)).toEqual(counted);
			if (scored) expect(results.map((r) => r.points)).toEqual(scored);
		}
	);

	it.each(vectors.errors)('rejects: $name', ({ scoring, seats, turns }) => {
		expect(() => playLeg({ scoring: scoring as Scoring }, seats, darts(turns))).toThrow();
	});
});

describe('cricket legs', () => {
	it('never change the state they start from', () => {
		const start = newLeg(2);
		applyCricketTurn(start, 0, { scoring: 'standard' }, [{ segment: 20, multiplier: 3 }]);
		expect(start).toEqual(newLeg(2));
	});

	it('take one to eight players, and only those', () => {
		expect(() => newLeg(0)).toThrow();
		expect(() => newLeg(9)).toThrow();
		expect(() =>
			applyCricketTurn(newLeg(2), 2, { scoring: 'none' }, [{ segment: 20, multiplier: 1 }])
		).toThrow();
	});
});
