// Development only: with `?demo` in the address and no reachable API, the scoring screen runs on
// this in-memory match so it can be tried without a backend. Nothing here is sent anywhere.
import type { MatchOut, MatchConfig } from '#lib/api/matches.ts';
import type { Advance } from '#lib/engine/atc.ts';
import type { Scoring } from '#lib/engine/cricket.ts';

/** Cricket or Around the Clock, named by its rule; without one it is 501. */
export type DemoRule = Scoring | Advance;

const NAMES = ['Mara', 'Jonas', 'Ines', 'Tomasz', 'Priya', 'Gus', 'Lena', 'Oskar'];

function game(rule: DemoRule | null): Pick<MatchOut, 'mode' | 'config'> {
	const length = { legsToWin: 2, setsToWin: null };
	const x01: MatchConfig = { start: 501, inRule: 'straight', outRule: 'double', ...length };
	if (!rule) return { mode: 'x01', config: x01 };
	if (rule === 'one' || rule === 'multiplier' || rule === 'doubles') {
		return { mode: 'atc', config: { advance: rule, bull: true, ...length } };
	}
	return { mode: 'cricket', config: { scoring: rule, ...length } };
}

/** An in-memory match for 1 to 8 players. */
export function demoMatch(seats = 2, rule: DemoRule | null = null): MatchOut {
	return {
		id: 0,
		...game(rule),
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
