import { describe, expect, it } from 'vitest';
import type { MatchSummary } from '#lib/api/matches.ts';
import { lines, plainDate, rules, target } from './matchview.ts';

// Friday 18 December 2026, midday.
const now = new Date(2026, 11, 18, 12);
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 20).toISOString();

describe('plainDate', () => {
	it.each([
		[at(2026, 12, 18), 'Today'],
		[at(2026, 12, 17), 'Yesterday'],
		[at(2026, 12, 15), 'Tuesday'],
		[at(2026, 12, 11), '11 Dec'],
		[at(2026, 1, 3), '3 Jan'],
		[at(2025, 12, 30), '30 Dec 2025'],
		['nonsense', '']
	])('%s', (iso, expected) => {
		expect(plainDate(iso, now)).toBe(expected);
	});
});

function match(over: Partial<MatchSummary> & { sets?: number | null }): MatchSummary {
	return {
		id: 'm',
		mode: 'x01',
		config: {
			start: 501,
			inRule: 'straight',
			outRule: 'double',
			legsToWin: 2,
			setsToWin: over.sets ?? null
		},
		status: 'done',
		league: null,
		createdAt: '',
		finishedAt: null,
		winnerPlayerId: 2,
		players: [
			{ seat: 0, playerId: 1, displayName: 'Ann', avatarUrl: null, legsWon: 1, setsWon: 0 },
			{ seat: 1, playerId: 2, displayName: 'Bo', avatarUrl: null, legsWon: 2, setsWon: 3 }
		],
		...over
	};
}

describe('lines and target', () => {
	it('uses legs and marks the winner', () => {
		expect(lines(match({}))).toEqual([
			{ playerId: 1, name: 'Ann', score: 1, won: false },
			{ playerId: 2, name: 'Bo', score: 2, won: true }
		]);
		expect(target(match({}))).toBe('First to 2 legs');
	});
	it('uses sets when played in sets', () => {
		expect(lines(match({ sets: 3 })).map((l) => l.score)).toEqual([0, 3]);
		expect(target(match({ sets: 1 }))).toBe('First to 1 set');
	});
});

describe('cricket', () => {
	const cricket = match({
		mode: 'cricket',
		config: { scoring: 'cutthroat', legsToWin: 3, setsToWin: null }
	});
	it('is named in the rules and the list', () => {
		expect(rules(cricket)).toBe('Cricket, cutthroat, first to 3 legs');
		expect(target(cricket)).toBe('Cricket, first to 3 legs');
		expect(rules(match({}))).toBe('501, double out, first to 2 legs');
	});
});

describe('around the clock', () => {
	const clock = (bull: boolean) =>
		match({ mode: 'atc', config: { advance: 'doubles', bull, legsToWin: 1, setsToWin: null } });
	it('is named in the rules and the list', () => {
		expect(rules(clock(true))).toBe('Around the Clock, doubles only, first to 1 leg');
		expect(rules(clock(false))).toBe('Around the Clock, doubles only, no bull, first to 1 leg');
		expect(target(clock(true))).toBe('Around the Clock, first to 1 leg');
	});
});
