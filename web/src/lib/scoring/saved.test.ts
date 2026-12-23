import { beforeEach, describe, expect, it } from 'vitest';
import type { MatchOut } from '#lib/api/matches.ts';
import { demoMatch } from './demo.ts';
import { forgetMatches, outboxKey, resumable, savedMatch, saveMatch } from './saved.ts';

const match = (id: number, more: Partial<MatchOut> = {}): MatchOut => ({
	...demoMatch(2),
	id,
	...more
});
const queue = (id: number) =>
	localStorage.setItem(
		outboxKey(id),
		JSON.stringify([{ kind: 'turn', id: `t${id}`, legIndex: 0, seat: 0, total: 60, clientTs: '' }])
	);

describe('saved matches', () => {
	beforeEach(() => localStorage.clear());

	it('gives back what was saved', () => {
		const played = match(7);
		saveMatch(played);
		expect(savedMatch(7)).toEqual(played);
		expect(savedMatch('7')).toEqual(played);
		expect(savedMatch(8)).toBeNull();
	});

	it('ignores broken entries', () => {
		localStorage.setItem('dartboard.match.7', '{');
		localStorage.setItem('dartboard.match.8', '{"savedAt":1}');
		expect(savedMatch(7)).toBeNull();
		expect(savedMatch(8)).toBeNull();
		expect(resumable()).toEqual([]);
	});

	it('keeps the last five, and any with turns to send', () => {
		saveMatch(match(1));
		queue(1);
		for (let id = 2; id <= 8; id++) {
			const text = JSON.stringify({ savedAt: id, match: match(id) });
			localStorage.setItem(`dartboard.match.${id}`, text);
		}
		localStorage.setItem('dartboard.match.1', JSON.stringify({ savedAt: 1, match: match(1) }));
		saveMatch(match(9));
		expect([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((id) => savedMatch(id))).toEqual([1, 5, 6, 7, 8, 9]);
	});

	it('offers running matches and finished ones that still have to send', () => {
		saveMatch(match(1));
		saveMatch(match(2, { status: 'done' }));
		queue(1);
		expect(resumable()).toEqual([
			{ id: 1, names: match(1).players.map((p) => p.displayName), waiting: 1 }
		]);
	});

	it('forgets all of them but never the queue', () => {
		saveMatch(match(1));
		queue(1);
		forgetMatches();
		expect(savedMatch(1)).toBeNull();
		expect(localStorage.getItem(outboxKey(1))).not.toBeNull();
	});
});
