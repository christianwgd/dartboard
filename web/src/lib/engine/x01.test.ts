import { describe, expect, it } from 'vitest';
import vectors from '../../../../shared/x01-vectors.json';
import { applyTurn, configFromJson, legStarter, legWinner, matchState, type Dart } from './x01.ts';

interface Case {
	name: string;
	kind: string;
	config?: Record<string, unknown>;
	input: Record<string, unknown>;
	expected: Record<string, unknown>;
}

function run(c: Case): unknown {
	const i = c.input;
	switch (c.kind) {
		case 'turn': {
			const config = configFromJson(c.config);
			const remaining = i.remaining as number;
			const r =
				i.total !== undefined
					? applyTurn(remaining, config, { total: i.total as number })
					: applyTurn(remaining, config, {
							darts: (i.darts as [number, number][]).map(([segment, multiplier]): Dart => ({
								segment,
								multiplier
							}))
						});
			return {
				remaining_after: r.remainingAfter,
				is_bust: r.isBust,
				is_checkout: r.isCheckout
			};
		}
		case 'leg_starter':
			return {
				seat: legStarter(
					i.leg_index as number,
					i.num_players as number,
					(i.first_starter as number | undefined) ?? 0
				)
			};
		case 'leg_winner':
			return { seat: legWinner(i.turns as [number, boolean][]) };
		case 'match_state': {
			const s = matchState(
				configFromJson(c.config),
				i.num_players as number,
				i.leg_winners as number[]
			);
			return { legs: s.legs, sets: s.sets, winner: s.winner };
		}
		default:
			throw new Error(`unknown kind ${c.kind}`);
	}
}

describe('shared x01 vectors', () => {
	const cases = vectors.cases as Case[];
	it('has cases', () => expect(cases.length).toBeGreaterThan(100));
	it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
		if (c.expected.error) expect(() => run(c)).toThrow();
		else expect(run(c)).toEqual(c.expected);
	});
});
