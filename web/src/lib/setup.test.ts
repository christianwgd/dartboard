import { describe, expect, it } from 'vitest';
import {
	defaultSetup,
	initialOrder,
	move,
	nonMembers,
	problem,
	restore,
	save,
	shuffle,
	toBody,
	toggle
} from './setup.ts';

function memory(initial?: string) {
	let value = initial ?? null;
	return {
		getItem: () => value,
		setItem: (_k: string, v: string) => {
			value = v;
		}
	};
}

describe('toggle', () => {
	it.each([
		[[], 1, [1]],
		[[1, 2], 3, [1, 2, 3]],
		[[1, 2, 3], 2, [1, 3]],
		[[1, 2, 3, 4, 5, 6, 7, 8], 9, [1, 2, 3, 4, 5, 6, 7, 8]],
		[[1, 2, 3, 4, 5, 6, 7, 8], 8, [1, 2, 3, 4, 5, 6, 7]]
	])('%j + %j', (order, id, expected) => {
		expect(toggle(order, id)).toEqual(expected);
	});
});

describe('move', () => {
	it.each([
		[[1, 2, 3], 2, -1, [2, 1, 3]],
		[[1, 2, 3], 2, 1, [1, 3, 2]],
		[[1, 2, 3], 1, -1, [1, 2, 3]],
		[[1, 2, 3], 3, 1, [1, 2, 3]],
		[[1, 2, 3], 9, 1, [1, 2, 3]]
	] as const)('%j %j %j', (order, id, step, expected) => {
		expect(move(order, id, step)).toEqual(expected);
	});
});

describe('shuffle', () => {
	it('keeps the same players and does not touch the input', () => {
		const input = [1, 2, 3, 4];
		const out = shuffle(input, () => 0.5);
		expect([...out].sort()).toEqual([1, 2, 3, 4]);
		expect(input).toEqual([1, 2, 3, 4]);
	});
	it('is deterministic for a fixed source', () => {
		expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
	});
});

describe('initialOrder', () => {
	it.each([
		[[3, 1], [1, 2, 3], 2, [3, 1]],
		[[3, 9], [1, 2, 3], 2, [3]],
		[[], [1, 2, 3], 2, [2]],
		[[], [1, 3], 2, []],
		[[], [1, 3], null, []],
		[[1, 1, 3], [1, 3], 3, [1, 3]]
	])('%j', (remembered, available, me, expected) => {
		expect(initialOrder(remembered, available, me)).toEqual(expected);
	});
});

describe('league validation', () => {
	const league = { id: 4, name: 'Tuesday League', playerIds: [1, 2] };
	const players = [
		{ id: 1, displayName: 'Ann' },
		{ id: 2, displayName: 'Bo' },
		{ id: 3, displayName: 'Cy' },
		{ id: 4, displayName: 'Di' }
	];
	it('lists non-members', () => {
		expect(nonMembers([1, 3, 4], league)).toEqual([3, 4]);
		expect(nonMembers([1, 3], null)).toEqual([]);
	});
	it('needs a player', () => {
		expect(problem(defaultSetup(), null, players)).toBe('Pick at least one player.');
	});
	it('names who is not a member', () => {
		const state = { ...defaultSetup(), order: [1, 3], leagueId: 4 };
		expect(problem(state, league, players)).toBe(
			'Cy is not in Tuesday League. Only members can play a league match. Remove them or choose quick play.'
		);
		const two = { ...state, order: [3, 4] };
		expect(problem(two, league, players)).toContain('Cy and Di are not in Tuesday League');
	});
	it('accepts members and quick play', () => {
		expect(problem({ ...defaultSetup(), order: [1, 2] }, league, players)).toBeNull();
		expect(problem({ ...defaultSetup(), order: [3] }, null, players)).toBeNull();
	});
});

describe('toBody', () => {
	it('builds the request', () => {
		const state = { ...defaultSetup(), order: [2, 1], legsToWin: 3 };
		expect(toBody(state)).toEqual({
			mode: 'x01',
			config: { start: 501, inRule: 'straight', outRule: 'double', legsToWin: 3, setsToWin: null },
			playerIds: [2, 1],
			leagueId: null
		});
	});
	it('sends sets only when playing sets and clamps', () => {
		const state = { ...defaultSetup(), order: [1], playSets: true, setsToWin: 99, legsToWin: 0 };
		expect(toBody(state).config).toMatchObject({ setsToWin: 7, legsToWin: 1 });
	});
});

describe('persistence', () => {
	it('round-trips', () => {
		const store = memory();
		const state = {
			...defaultSetup(),
			order: [5, 2],
			start: 301,
			outRule: 'master' as const,
			inRule: 'double' as const,
			playSets: true,
			setsToWin: 3,
			leagueId: 7
		};
		save(state, store);
		expect(restore(store)).toEqual(state);
	});
	it.each([
		['not json'],
		['null'],
		['{"start":999,"legsToWin":50,"outRule":"x","order":[1,1,"a",2]}']
	])('survives %s', (text) => {
		const result = restore(memory(text));
		expect(result.start).toBe(501);
		expect(result.outRule).toBe('double');
		expect(result.legsToWin).toBeLessThanOrEqual(11);
		expect(new Set(result.order).size).toBe(result.order.length);
	});
	it('falls back to defaults without storage', () => {
		expect(restore(undefined as never)).toEqual(defaultSetup());
	});
});
