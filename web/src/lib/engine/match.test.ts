import { describe, expect, it } from 'vitest';
import { addDart, commit, EMPTY_PENDING, replay, undo, type Pending, type Turn } from './match.ts';
import { dart, makeConfig, type Dart } from './x01.ts';

const cfg = (o = {}) => makeConfig(o);
const total = (n: number): Turn => ({ total: n });
const darts = (...d: Dart[]): Turn => ({ darts: d });
const D = (n: number) => dart(n, 2);
const T = (n: number) => dart(n, 3);
const S = (n: number) => dart(n, 1);

describe('replay', () => {
	it('starts fresh', () => {
		const v = replay(cfg(), 2, []);
		expect(v.seats.map((s) => s.remaining)).toEqual([501, 501]);
		expect(v.currentSeat).toBe(0);
		expect(v.dartsInHand).toBe(3);
		expect(v.winner).toBeNull();
		expect(v.legIndex).toBe(0);
	});

	it.each([
		['one turn', [total(60)], [441, 501], 1],
		['two turns', [total(60), total(100)], [441, 401], 0],
		['bust passes the turn', [total(100), total(180), total(100)], [301, 321], 1],
		[
			'darts and totals mix',
			[darts(T(20), T(20), T(20)), total(45), darts(S(1), S(1))],
			[319, 456],
			1
		]
	] as const)('%s', (_n, turns, remaining, current) => {
		const v = replay(cfg(), 2, turns);
		expect(v.seats.map((s) => s.remaining)).toEqual(remaining);
		expect(v.currentSeat).toBe(current);
	});

	it('bust turn leaves the score alone', () => {
		const v = replay(cfg({ start: 101 }), 2, [total(60), total(180)]);
		expect(v.seats.map((s) => s.remaining)).toEqual([41, 101]);
		const dead = replay(cfg({ start: 101 }), 2, [total(100)]);
		expect(dead.seats[0].remaining).toBe(101); // 1 left is a bust with double-out
		expect(dead.currentSeat).toBe(1);
	});

	it('a checkout wins the leg and the next leg starts with the other seat', () => {
		const v = replay(cfg({ start: 40, legsToWin: 2 }), 2, [darts(D(20)), total(10), total(30)]);
		expect(v.lastLegWinner).toBeNull();
		const won = replay(cfg({ start: 40, legsToWin: 2 }), 2, [darts(D(20))]);
		expect(won.lastLegWinner).toBe(0);
		expect(won.seats.map((s) => s.legs)).toEqual([1, 0]);
		expect(won.seats.map((s) => s.remaining)).toEqual([40, 40]);
		expect(won.legIndex).toBe(1);
		expect(won.legStarter).toBe(1);
		expect(won.currentSeat).toBe(1);
		expect(v.legIndex).toBe(1);
	});

	it('finishes the match and freezes the view', () => {
		const v = replay(cfg({ start: 40 }), 2, [darts(D(20))]);
		expect(v.matchFinished).toBe(true);
		expect(v.winner).toBe(0);
		expect(v.currentSeat).toBe(0);
		expect(v.dartsInHand).toBe(0);
		expect(v.seats[0].remaining).toBe(0);
		expect(() => replay(cfg({ start: 40 }), 2, [darts(D(20)), total(10)])).toThrow();
	});

	it('plays sets: legs reset when a set is won', () => {
		const config = cfg({ start: 40, legsToWin: 2, setsToWin: 2 });
		// seat 0 starts leg 0, seat 1 leg 1, seat 0 leg 2 ...
		const w0 = darts(D(20));
		const turns: Turn[] = [
			w0, // leg 0 won by seat 0
			darts(D(20)), // leg 1 started by seat 1, seat 1 wins -> 1-1
			w0 // leg 2 started by seat 0 -> seat 0 wins 2-1, takes set
		];
		const v = replay(config, 2, turns);
		expect(v.seats.map((s) => s.sets)).toEqual([1, 0]);
		expect(v.seats.map((s) => s.legs)).toEqual([0, 0]);
		expect(v.matchFinished).toBe(false);
		expect(v.legIndex).toBe(3);
	});

	it('three seats rotate within a leg and between legs', () => {
		const v = replay(cfg({ start: 100, legsToWin: 2 }), 3, [total(10), total(20), total(30)]);
		expect(v.currentSeat).toBe(0);
		const won = replay(cfg({ start: 40, legsToWin: 2 }), 3, [total(1), darts(D(20))]);
		expect(won.lastLegWinner).toBe(1);
		expect(won.legStarter).toBe(1);
		expect(v.seats.map((s) => s.remaining)).toEqual([90, 80, 70]);
	});

	it('averages the current leg only', () => {
		const v = replay(cfg(), 2, [total(60), total(100), total(45)]);
		expect(v.seats[0].average).toBe(52.5);
		expect(v.seats[1].average).toBe(100);
		expect(v.seats[0].darts).toBe(6);
		const fresh = replay(cfg({ start: 40, legsToWin: 2 }), 2, [total(20), total(20), darts(D(10))]);
		expect(fresh.seats.map((s) => s.average)).toEqual([0, 0]);
	});

	it('counts the real number of darts and busts as zero', () => {
		const v = replay(cfg({ start: 501 }), 2, [darts(T(20), T(20)), darts(S(1))]);
		expect(v.seats[0].darts).toBe(2);
		expect(v.seats[0].average).toBe(180);
		expect(v.seats[1].average).toBe(3);
		const bust = replay(cfg({ start: 101 }), 1, [darts(T(20), T(20))]);
		expect(bust.seats[0].remaining).toBe(101);
		expect(bust.seats[0].darts).toBe(2);
		expect(bust.seats[0].average).toBe(0);
	});

	it('rejects invalid turns', () => {
		expect(() => replay(cfg(), 2, [total(163)])).toThrow();
		expect(() => replay(cfg(), 2, [darts()])).toThrow();
	});
});

describe('darts in hand and pending darts', () => {
	it('counts down and previews the score', () => {
		const base = replay(cfg(), 2, []);
		const a = addDart(base, T(20));
		expect(a.ended).toBeNull();
		const v = replay(cfg(), 2, [], a.pending);
		expect(v.dartsInHand).toBe(2);
		expect(v.seats[0].liveRemaining).toBe(441);
		expect(v.seats[0].remaining).toBe(501);
		expect(v.seats[1].liveRemaining).toBe(501);
		expect(v.pendingResult?.remainingAfter).toBe(441);
	});

	it('ends after three darts', () => {
		let pending: Pending = EMPTY_PENDING;
		const ends: (string | null)[] = [];
		for (const d of [S(1), S(2), S(3)]) {
			const r = addDart(replay(cfg(), 2, [], pending), d);
			pending = r.pending;
			ends.push(r.ended);
		}
		expect(ends).toEqual([null, null, 'darts']);
		expect(() => addDart(replay(cfg(), 2, [], pending), S(1))).toThrow();
		const turns = commit([], pending);
		expect(replay(cfg(), 2, turns).seats[0].remaining).toBe(495);
	});

	it('ends on a bust and on a checkout', () => {
		const config = cfg({ start: 40 });
		const bust = addDart(replay(config, 2, []), T(20));
		expect(bust.ended).toBe('bust');
		expect(bust.result.isBust).toBe(true);
		const out = addDart(replay(config, 2, []), D(20));
		expect(out.ended).toBe('checkout');
		const noDouble = addDart(replay(cfg({ start: 20 }), 2, []), S(20));
		expect(noDouble.ended).toBe('bust');
	});

	it('is not finished by the third dart when it checks out', () => {
		const config = cfg({ start: 100 });
		let pending: Pending = EMPTY_PENDING;
		for (const d of [T(20), S(20)]) pending = addDart(replay(config, 2, [], pending), d).pending;
		const r = addDart(replay(config, 2, [], pending), D(10));
		expect(r.ended).toBe('checkout');
	});

	it('refuses darts once the match is over', () => {
		const v = replay(cfg({ start: 40 }), 2, [darts(D(20))]);
		expect(() => addDart(v, S(1))).toThrow();
	});
});

describe('undo', () => {
	it('drops the last pending dart first', () => {
		const turns = [total(60)];
		const r = undo(turns, { darts: [S(1), S(2)] });
		expect(r.turns).toBe(turns);
		expect(r.pending.darts).toEqual([S(1)]);
		const r2 = undo(r.turns, r.pending);
		expect(r2.pending.darts).toEqual([]);
		expect(r2.turns).toHaveLength(1);
		expect(undo(r2.turns, r2.pending).turns).toHaveLength(0);
	});

	it('removes a bust turn', () => {
		const config = cfg({ start: 101 });
		const turns = [total(100), total(180)];
		expect(replay(config, 2, turns).seats[1].remaining).toBe(101);
		const r = undo(turns);
		expect(replay(config, 2, r.turns).currentSeat).toBe(1);
	});

	it('works across a leg boundary and a set boundary', () => {
		const config = cfg({ start: 40, legsToWin: 1, setsToWin: 2 });
		// seat 0 wins leg 0, seat 1 starts and wins leg 1 (1-1 in sets), seat 0 wins leg 2 and the match
		const turns: Turn[] = [darts(D(20)), darts(D(20)), darts(D(20))];
		const done = replay(config, 2, turns);
		expect(done.matchFinished).toBe(true);
		const back = replay(config, 2, undo(turns).turns);
		expect(back.matchFinished).toBe(false);
		expect(back.seats.map((s) => s.sets)).toEqual([1, 1]);
		expect(back.legStarter).toBe(0);
		const back2 = replay(config, 2, undo(undo(turns).turns).turns);
		expect(back2.seats.map((s) => s.sets)).toEqual([1, 0]);
		expect(back2.legIndex).toBe(1);
		expect(back2.currentSeat).toBe(1);
	});

	it('does nothing on an empty match', () => {
		const r = undo([]);
		expect(r.turns).toEqual([]);
		expect(r.pending.darts).toEqual([]);
	});

	it('does not mutate its input', () => {
		const turns = Object.freeze([total(60), total(45)]);
		const pending = Object.freeze({ darts: Object.freeze([S(1)]) });
		expect(() => undo(turns, pending)).not.toThrow();
		expect(() => replay(cfg(), 2, turns, pending)).not.toThrow();
		expect(turns).toHaveLength(2);
	});
});

describe('performance', () => {
	it('replays 400 turns in under 2 ms', () => {
		const config = cfg({ start: 501, legsToWin: 50 });
		const turns: Turn[] = [];
		for (let i = 0; i < 400; i++) turns.push(total(i % 3 === 0 ? 85 : 41));
		for (let i = 0; i < 50; i++) replay(config, 2, turns); // warm up
		const runs = 200;
		const t0 = performance.now();
		for (let i = 0; i < runs; i++) replay(config, 2, turns);
		const perReplay = (performance.now() - t0) / runs;
		expect(perReplay).toBeLessThan(2);
	});
});
