// Development only: with `?demo` in the address and no reachable API, the scoring screen runs on
// this in-memory match so it can be tried without a backend. Nothing here is sent anywhere.
import type { MatchOut } from '#lib/api/matches.ts';
import type { Scoring } from '#lib/engine/cricket.ts';

const NAMES = ['Mara', 'Jonas', 'Ines', 'Tomasz', 'Priya', 'Gus', 'Lena', 'Oskar'];

/** An in-memory match for 1 to 8 players: 501, or Cricket with the given scoring. */
export function demoMatch(seats = 2, scoring: Scoring | null = null): MatchOut {
	return {
		id: 0,
		mode: scoring ? 'cricket' : 'x01',
		config: scoring
			? { scoring, legsToWin: 2, setsToWin: null }
			: { start: 501, inRule: 'straight', outRule: 'double', legsToWin: 2, setsToWin: null },
		status: 'live',
		league: null,
		createdAt: new Date().toISOString(),
		finishedAt: null,
		winnerPlayerId: null,
		players: NAMES.slice(0, seats).map((displayName, seat) => ({
			seat,
			playerId: seat + 1,
			displayName,
			avatarUrl: null,
			legsWon: 0,
			setsWon: 0
		})),
		legs: [{ id: 1, index: 0, setNo: null, ord: 1, starterSeat: 0, winnerSeat: null, turns: [] }]
	};
}
