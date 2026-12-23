import { describe, expect, it } from 'vitest';
import { canWatchMatch, type MatchStatus } from './matches.ts';

const match = (status: MatchStatus = 'live') => ({
	status,
	createdById: 1,
	players: [{ seat: 0, playerId: 7, displayName: 'Ann', avatarUrl: null, legsWon: 0, setsWon: 0 }]
});
const user = (id: number, playerId: number, isStaff = false) => ({
	id,
	isStaff,
	player: { id: playerId }
});

describe('who can watch', () => {
	it('players, whoever started it and staff', () => {
		expect(canWatchMatch(match(), user(2, 7))).toBe(true);
		expect(canWatchMatch(match(), user(1, 8))).toBe(true);
		expect(canWatchMatch(match(), user(3, 9, true))).toBe(true);
	});
	it('nobody else, and only while it runs', () => {
		expect(canWatchMatch(match(), user(3, 9))).toBe(false);
		expect(canWatchMatch(match(), null)).toBe(false);
		expect(canWatchMatch(match('done'), user(1, 7))).toBe(false);
	});
});
