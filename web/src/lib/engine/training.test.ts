import { describe, expect, it } from 'vitest';
import vectors from '../../../../shared/training-vectors.json';
import { drawFinishes, progress, RANGES, variantOf, type Drill, type Level } from './training.ts';
import { isCheckoutTotal, type Dart } from './x01.ts';

interface Game {
	drill: string;
	darts: number[][];
}

const drillOf = ({ drill, ...rest }: Game) => ({ ...rest, name: drill }) as unknown as Drill;
const dartsOf = (game: Game): Dart[] =>
	game.darts.map(([segment, multiplier]) => ({ segment, multiplier }));

describe('shared training games', () => {
	it.each(vectors.games)('$name', (game) => {
		const { score, hits, done } = progress(drillOf(game), dartsOf(game));
		expect({ score, hits, done }).toEqual({ score: game.score, hits: game.hits, done: true });
	});

	it.each(vectors.errors)('is not a finished game: $name', (game) => {
		const judge = () => {
			if (!progress(drillOf(game), dartsOf(game)).done) throw new Error('not finished');
		};
		expect(judge).toThrow();
	});
});

describe('a training game under way', () => {
	const miss = { segment: 0, multiplier: 0 };

	it("moves Bob's 27 on after three darts", () => {
		const state = progress({ name: 'bobs27' }, [{ segment: 1, multiplier: 2 }, miss, miss, miss]);
		expect(state.score).toBe(29);
		expect(state.rounds.map((r) => [r.target, r.darts.length, r.change])).toEqual([
			[1, 3, 2],
			[2, 1, 0]
		]);
	});

	it('shows what is left of a finish and starts the next one', () => {
		const drill: Drill = { name: 'checkout', level: '80', finishes: Array(10).fill(60) };
		const twenty = { segment: 20, multiplier: 1 };
		expect(progress(drill, [twenty]).left).toBe(40);
		const next = progress(drill, [twenty, { segment: 20, multiplier: 2 }]);
		expect([next.left, next.score, next.rounds.length]).toEqual([60, 1, 2]);
	});

	it('counts every dart at a number at once', () => {
		const state = progress({ name: 'number', target: 20, ring: 'any' }, [
			{ segment: 20, multiplier: 3 }
		]);
		expect([state.score, state.hits, state.done]).toEqual([3, 1, false]);
	});
});

it('draws ten different finishes that exist', () => {
	for (const level of Object.keys(RANGES) as Level[]) {
		for (const random of [() => 0, () => 0.999, Math.random]) {
			const finishes = drawFinishes(level, random);
			expect(new Set(finishes).size).toBe(10);
			expect(() => progress({ name: 'checkout', level, finishes }, [])).not.toThrow();
			expect(finishes.every((n) => isCheckoutTotal('double', n))).toBe(true);
		}
	}
});

it('names what can be compared', () => {
	expect(variantOf({ name: 'number', target: 16, ring: 'double' })).toBe('D16');
	expect(variantOf({ name: 'number', target: 25, ring: 'any' })).toBe('25');
	expect(variantOf({ name: 'bobs27' })).toBe('');
});
