import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Award } from '#lib/achievements.ts';
import type { MatchOut, TurnOut } from '#lib/api/matches.ts';
import type { WatchReply } from '#lib/api/watch.ts';
import type { Dart } from '#lib/engine/x01.ts';
import { demoMatch } from './demo.ts';
import { inBoard, knowsDarts, momentBetween, sceneOf, Watcher } from './watcher.svelte.ts';

const T20: Dart = { segment: 20, multiplier: 3 };
const CHECKOUT: Dart[] = [T20, { segment: 19, multiplier: 3 }, { segment: 12, multiplier: 2 }];

/** A two-player match with these totals (or darts) thrown in order; a won leg starts the next. */
function matchWith(turns: (number | Dart[])[], change: Partial<MatchOut> = {}): MatchOut {
	const match = { ...demoMatch(2), id: 7, ...change };
	const legs = [{ ...match.legs[0], turns: [] as TurnOut[] }];
	turns.forEach((t, i) => {
		const won = Array.isArray(t) && t === CHECKOUT;
		legs.at(-1)!.turns.push({
			id: `t${i}`,
			seat: i % 2,
			ord: legs.at(-1)!.turns.length + 1,
			total: Array.isArray(t) ? 0 : t,
			remainingAfter: 0,
			isBust: false,
			isCheckout: won,
			dartsUsed: 3,
			darts: Array.isArray(t) ? t : []
		});
		if (won) legs.push({ ...legs[0], id: legs.length + 1, index: legs.length, turns: [] });
	});
	return { ...match, legs };
}
const scene = (turns: (number | Dart[])[], darts: Dart[] = [], change?: Partial<MatchOut>) =>
	sceneOf(matchWith(turns, change), darts);

const CRICKET: Partial<MatchOut> = {
	mode: 'cricket',
	config: { scoring: 'standard', legsToWin: 2, setsToWin: null }
};

describe('watching cricket', () => {
	const T19: Dart = { segment: 19, multiplier: 3 };
	it('shows marks, points and nine marks once', () => {
		const open = scene([], [T20, T20, T19], CRICKET);
		expect(open.view.seats[0].marks).toEqual([3, 3, 0, 0, 0, 0, 0]);
		expect(open.view.seats[0].liveRemaining).toBe(60);
		expect(momentBetween(scene([], [T20, T20], CRICKET), open)).toEqual({ kind: 'max', seat: 0 });
		const done = scene([[T20, T20, T19]], [], CRICKET);
		expect(momentBetween(open, done)).toBeNull();
		expect(done.stats[0]).toMatchObject({ average: 9, last: { scored: 9 } });
	});
});

const CLOCK: Partial<MatchOut> = {
	mode: 'atc',
	config: { advance: 'one', bull: false, legsToWin: 2, setsToWin: null }
};

describe('watching around the clock', () => {
	const run = (from: number, to: number): Dart[] =>
		Array.from({ length: to - from + 1 }, (_, i) => ({ segment: from + i, multiplier: 1 }));
	const MISS: Dart = { segment: 0, multiplier: 0 };
	const missed = [MISS, MISS, MISS];
	const almost = [1, 4, 7, 10, 13, 16].flatMap((n) => [run(n, n + 2), missed]);

	it('shows how far everyone is, and the leg that was won', () => {
		const before = scene(almost, run(19, 19), CLOCK);
		expect(before.view.seats.map((s) => s.liveRemaining)).toEqual([1, 20]);
		expect(before.view.turnMarks).toBe(1);
		const won = scene([...almost, run(19, 20)], [], CLOCK);
		expect(momentBetween(before, won)).toEqual({ kind: 'leg', seat: 0, checkout: null });
		expect(won.stats[0]).toMatchObject({ average: 100, highestTurn: 3, bestLeg: 20, legsWon: 1 });
		expect(won.stats[1]).toMatchObject({ average: 0, bestLeg: null, last: { scored: 0 } });
	});
});

describe('what watchers see', () => {
	it('counts the darts of the open turn', () => {
		const s = scene([60], [T20]);
		expect(s.view.currentSeat).toBe(1);
		expect(s.view.seats[1].liveRemaining).toBe(441);
	});

	it('still shows the match when the open darts do not fit', () => {
		expect(scene([60], [T20, T20, T20, T20]).view.seats[1].liveRemaining).toBe(501);
	});

	it('shows a 180 once, not again when the turn is recorded', () => {
		const open = scene([], [T20, T20, T20]);
		expect(momentBetween(scene([], [T20, T20]), open)).toEqual({ kind: 'max', seat: 0 });
		expect(momentBetween(open, scene([[T20, T20, T20]]))).toBeNull();
	});

	it('keeps the darts in the board when their turn is recorded', () => {
		const open = inBoard(scene([60], [T20, T20]));
		expect(open.darts).toHaveLength(2);
		expect(inBoard(scene([60, [T20, T20]]))).toEqual(open);
		expect(inBoard(scene([60, [T20, T20]], [T20])).turn).not.toBe(open.turn);
		expect(inBoard(scene([60])).darts).toEqual([]);
	});

	it('knows where darts went until a whole round is entered as totals', () => {
		expect(knowsDarts(scene([]))).toBe(true);
		expect(knowsDarts(scene([[T20], 60]))).toBe(true);
		expect(knowsDarts(scene([[T20], 60, 60]))).toBe(false);
		expect(knowsDarts(scene([60, 60], [T20]))).toBe(true);
	});

	it('shows a 180 that was entered as a total', () => {
		expect(momentBetween(scene([]), scene([180]))).toEqual({ kind: 'max', seat: 0 });
	});

	it('shows a bust with the score it goes back to', () => {
		const before = [180, 0, 180, 0, 101, 0];
		expect(momentBetween(scene(before), scene(before, [T20]))).toEqual({
			kind: 'bust',
			seat: 0,
			remaining: 40
		});
	});

	it('shows who won the leg and with what', () => {
		const before = [180, 0, 180, 0];
		expect(momentBetween(scene(before, CHECKOUT), scene([...before, CHECKOUT]))).toEqual({
			kind: 'leg',
			seat: 0,
			checkout: 141
		});
	});

	it('shows who won the match, but not when the page is opened afterwards', () => {
		const one: Partial<MatchOut> = { config: { ...demoMatch(2).config, legsToWin: 1 } };
		const before = [180, 0, 180, 0];
		const over = scene([...before, CHECKOUT], [], one);
		expect(momentBetween(scene(before, CHECKOUT, one), over)).toEqual({
			kind: 'match',
			seat: 0,
			checkout: 141
		});
		expect(momentBetween(null, over)).toBeNull();
		expect(momentBetween(over, scene(before, [], one))).toBeNull();
	});

	it('shows nothing on arrival, after an undo, or for another match', () => {
		expect(momentBetween(null, scene([180]))).toBeNull();
		expect(momentBetween(scene([180, 26]), scene([180]))).toBeNull();
		expect(momentBetween(scene([]), scene([180], [], { id: 8 }))).toBeNull();
	});
});

describe('following a link', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	function follow(replies: WatchReply[]) {
		const asked: string[] = [];
		const watcher = new Watcher('token', async (_, since) => {
			asked.push(since);
			return replies.length > 1 ? replies.shift()! : replies[0];
		});
		watcher.start();
		return { watcher, asked };
	}
	const fresh = (
		version: string,
		turns: (number | Dart[])[],
		change?: Partial<MatchOut>,
		awards: Award[] = []
	): WatchReply => ({
		status: 'new',
		version,
		match: matchWith(turns, change),
		darts: [],
		awards
	});

	it('asks again every second, only for what is new', async () => {
		const { watcher, asked } = follow([fresh('a', []), { status: 'same' }, fresh('b', [60])]);
		await vi.advanceTimersByTimeAsync(2100);
		expect(asked).toEqual(['', 'a', 'a']);
		expect(watcher.scene?.view.seats[0].remaining).toBe(441);
		watcher.stop();
		await vi.advanceTimersByTimeAsync(5000);
		expect(asked).toHaveLength(3);
	});

	it('mentions a lost connection on the second miss and recovers', async () => {
		const { watcher } = follow([
			fresh('a', []),
			{ status: 'offline' },
			{ status: 'offline' },
			{ status: 'same' }
		]);
		await vi.advanceTimersByTimeAsync(1100);
		expect(watcher.lost).toBe(false);
		await vi.advanceTimersByTimeAsync(1000);
		expect(watcher.lost).toBe(true);
		expect(watcher.scene).not.toBeNull();
		await vi.advanceTimersByTimeAsync(4000);
		expect(watcher.lost).toBe(false);
		watcher.stop();
	});

	it('stops asking once the link is gone', async () => {
		const { watcher, asked } = follow([fresh('a', []), { status: 'gone' }]);
		await vi.advanceTimersByTimeAsync(10_000);
		expect(watcher.status).toBe('gone');
		expect(asked).toHaveLength(2);
	});

	it('moves on to the rematch by itself', async () => {
		const { watcher } = follow([fresh('a', [], { status: 'done' }), fresh('b', [], { id: 9 })]);
		await vi.advanceTimersByTimeAsync(4100);
		expect(watcher.scene?.match.id).toBe(9);
		watcher.stop();
	});

	const over: Partial<MatchOut> = {
		status: 'done',
		config: { ...demoMatch(2).config, legsToWin: 1 }
	};
	const won = [180, 0, 180, 0, CHECKOUT];
	const prize = [{ key: 'max' } as Award];

	it('hands out achievements after the winner had the screen', async () => {
		const start = { ...over, status: 'live' } as const;
		const { watcher } = follow([
			fresh('a', [180, 0, 180, 0], start),
			fresh('b', won, over, prize),
			{ status: 'same' }
		]);
		await vi.advanceTimersByTimeAsync(5000);
		expect(watcher.moment).toBeNull();
		expect([watcher.awards.length, watcher.ceremony]).toEqual([1, false]);
		await vi.advanceTimersByTimeAsync(8000);
		expect([watcher.ceremony, watcher.surprise]).toEqual([true, true]);
		watcher.endCeremony();
		expect([watcher.ceremony, watcher.surprise]).toEqual([false, false]);
		watcher.stop();
	});

	it('does not celebrate again for who opens the page later, or once a rematch runs', async () => {
		const late = follow([fresh('b', won, over, prize), { status: 'same' }]).watcher;
		const next = follow([
			fresh('a', [180, 0, 180, 0], { ...over, status: 'live' }),
			fresh('b', won, over, prize),
			fresh('c', [], { id: 9 }),
			{ status: 'same' }
		]).watcher;
		await vi.advanceTimersByTimeAsync(20_000);
		expect([late.awards.length, late.ceremony]).toEqual([1, false]);
		expect([next.awards.length, next.ceremony]).toEqual([0, false]);
		late.stop();
		next.stop();
	});

	it('does not ask twice as often after being hidden and shown', async () => {
		const { watcher, asked } = follow([fresh('a', []), { status: 'same' }]);
		watcher.stop();
		watcher.start();
		await vi.advanceTimersByTimeAsync(3100);
		expect(asked.length).toBeLessThanOrEqual(5);
		watcher.stop();
	});
});
