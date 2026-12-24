import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchOut } from '#lib/api/matches.ts';
import { demoMatch } from './demo.ts';
import { Scorer } from './scorer.svelte.ts';

let match: MatchOut;
vi.mock('#lib/api/matches.ts', () => ({
	getMatch: async () => ({ ok: true, status: 200, data: match }),
	postTurn: async () => ({ status: 'unavailable' })
}));
vi.mock('#lib/api/watch.ts', () => ({
	getLink: async () => null,
	sendDarts: async () => true
}));

/** `levels` holds the computer's level per seat, null for a person. */
async function start(...levels: (number | null)[]) {
	match = demoMatch(levels.length);
	match.id = 5;
	match.players.forEach((p, i) => (p.computerLevel = levels[i]));
	const scorer = new Scorer(5);
	await scorer.load();
	return scorer;
}

function person(s: Scorer) {
	for (const n of [20, 5, 1]) s.pressNumber(n);
	vi.advanceTimersByTime(400);
	s.next();
}

describe('a computer in the match', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		localStorage.clear();
	});
	afterEach(() => void vi.useRealTimers());

	it('throws three darts and hands over', async () => {
		const s = await start(null, 3);
		expect(s.computer).toBeNull();
		s.playComputer();
		expect(s.pending).toHaveLength(0);
		person(s);
		expect(s.computer).toBe(3);
		for (let i = 1; i <= 3; i++) {
			s.playComputer();
			expect(s.pending).toHaveLength(i);
		}
		s.playComputer();
		expect(s.turns).toHaveLength(2);
		expect(s.computer).toBeNull();
	});

	it('cannot be entered for', async () => {
		const s = await start(null, 3);
		person(s);
		s.pressNumber(20);
		s.pressDart(20, 3);
		s.pressMiss();
		s.pressDigit(6);
		expect(s.pending).toEqual([]);
		expect(s.digits).toBe('');
		for (let i = 0; i < 3; i++) s.playComputer();
		vi.advanceTimersByTime(400);
		s.next();
		s.selectChip(0);
		expect(s.turns).toHaveLength(1);
		expect(s.selected).toBeNull();
	});

	it('gives the last dart of the person back on undo, past every computer', async () => {
		const s = await start(null, 1, 6);
		person(s);
		s.skipComputer();
		s.playComputer();
		expect(s.computer).toBe(6);
		s.undo();
		expect(s.turns).toHaveLength(0);
		expect(s.pending).toHaveLength(2);
		expect(s.computer).toBeNull();
	});

	it('throws the same darts again after an undo', async () => {
		const s = await start(null, 2);
		person(s);
		s.skipComputer();
		const first = s.turns[1].turn;
		s.undo();
		s.pressNumber(1);
		vi.advanceTimersByTime(400);
		s.next();
		s.skipComputer();
		expect(s.turns[1].turn).toEqual(first);
	});

	it('has nothing to undo before a person threw', async () => {
		const s = await start(4, null);
		s.playComputer();
		expect(s.undoable).toBe(false);
		s.undo();
		expect(s.pending).toHaveLength(1);
		s.skipComputer();
		expect(s.undoable).toBe(false);
		s.pressNumber(20);
		expect(s.undoable).toBe(true);
		s.undo();
		expect(s.turns).toHaveLength(1);
	});

	it('can win, and the win can be undone', async () => {
		const s = await start(null, 6);
		for (let i = 0; i < 200 && !s.finished; i++) {
			if (s.computer) s.skipComputer();
			else person(s);
		}
		expect(s.finished).toBe(true);
		expect(s.computer).toBeNull();
		s.undo();
		expect(s.finished).toBe(false);
		expect(s.computer).toBeNull();
		expect(s.pending).toHaveLength(2);
	});
});
