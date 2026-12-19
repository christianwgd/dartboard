import { describe, expect, it } from 'vitest';
import type { MatchOut } from '#lib/api/matches.ts';
import { judgeOf, replay, type Turn } from '#lib/engine/match.ts';
import { applyTurn, dart, makeConfig, type Dart } from '#lib/engine/x01.ts';
import { enterDart } from './input.ts';
import { applyQueue, type LocalTurn } from './model.ts';
import { Outbox, type Op, type SendResult } from './outbox.ts';
import { canUndo, restorePending, sendUndo, undoOnce, type Hand } from './undo.ts';

const S = (n: number) => dart(n, 1);
const D = (n: number) => dart(n, 2);

/** An in-memory server: records turns, answers like the real one and counts every call. */
function server() {
	const rows: { id: string; legIndex: number; seat: number; turn: Turn }[] = [];
	const calls = { deletes: 0, posts: 0 };
	let online = true;
	const send = async (op: Op): Promise<SendResult<MatchOut>> => {
		if (!online) return { status: 'offline' };
		if (op.kind === 'turn') {
			if (!rows.some((r) => r.id === op.id)) {
				calls.posts++;
				rows.push({
					id: op.id,
					legIndex: op.legIndex,
					seat: op.seat,
					turn: op.darts ? { darts: op.darts } : { total: op.total ?? 0 }
				});
			}
			return { status: 'ok' };
		}
		return sendUndo(op, {
			lastTurnId: async () => ({ status: 'last', id: rows.at(-1)?.id ?? null }),
			removeLast: async () => {
				calls.deletes++;
				rows.pop();
				return { status: 'ok' };
			}
		});
	};
	const match = (config: ReturnType<typeof makeConfig>): MatchOut => {
		const legs = new Map<number, MatchOut['legs'][number]>();
		for (const r of rows) {
			const leg = legs.get(r.legIndex) ?? {
				id: r.legIndex + 1,
				index: r.legIndex,
				setNo: null,
				ord: r.legIndex + 1,
				starterSeat: 0,
				winnerSeat: null,
				turns: []
			};
			leg.turns.push({
				id: r.id,
				seat: r.seat,
				ord: leg.turns.length + 1,
				total: r.turn.total ?? 0,
				remainingAfter: 0,
				isBust: false,
				isCheckout: false,
				dartsUsed: 3,
				darts: r.turn.darts ? [...r.turn.darts] : []
			});
			legs.set(r.legIndex, leg);
		}
		return {
			id: 1,
			mode: 'x01',
			config,
			status: 'live',
			league: null,
			createdAt: '',
			finishedAt: null,
			winnerPlayerId: null,
			players: [0, 1].map((seat) => ({
				seat,
				playerId: seat + 1,
				displayName: `P${seat}`,
				avatarUrl: null,
				legsWon: 0,
				setsWon: 0
			})),
			legs: [...legs.values()]
		};
	};
	return {
		rows,
		calls,
		send,
		match,
		setOnline: (v: boolean) => (online = v)
	};
}

function memory() {
	const data = new Map<string, string>();
	return {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	};
}

/** The scoring state without the UI: committed turns, darts in hand, an outbox. */
function table(config: ReturnType<typeof makeConfig>, storage = memory(), srv = server()) {
	let n = 0;
	const outbox = new Outbox<MatchOut>({
		key: 'k',
		storage,
		send: srv.send,
		onConflict: (_m, rest) => [...rest],
		schedule: () => () => {}
	});
	const t = {
		config,
		srv,
		storage,
		outbox,
		turns: [] as LocalTurn[],
		pending: [] as Dart[],
		base: () =>
			replay(
				config,
				2,
				t.turns.map((x) => x.turn)
			),
		commit(turn: Turn) {
			const base = t.base();
			const id = `t${++n}`;
			t.turns = [...t.turns, { id, turn }];
			t.pending = [];
			outbox.enqueue({
				kind: 'turn',
				id,
				legIndex: base.legIndex,
				seat: base.currentSeat,
				...(turn.darts ? { darts: [...turn.darts] } : { total: turn.total }),
				clientTs: ''
			});
		},
		/** Enters one dart the way the keypad does. */
		dart(d: Dart) {
			const base = t.base();
			const r = enterDart(t.pending, d, judgeOf(base));
			if (r.ended) t.commit({ darts: r.darts });
			else t.pending = r.darts;
		},
		turn(turn: Turn) {
			if (turn.darts) for (const d of turn.darts) t.dart(d);
			else t.commit(turn);
		},
		undo() {
			const r = undoOnce(t, outbox, () => `u${++n}`);
			t.turns = [...r.turns];
			t.pending = [...r.pending];
			return r;
		},
		flush: () => outbox.flush()
	};
	return t;
}

const config = makeConfig({ start: 101, outRule: 'double', legsToWin: 2 });
const judge = (remaining: number) => (darts: readonly Dart[]) =>
	applyTurn(remaining, config, { darts });

/** Two legs, mixed entry: totals, a three-dart turn, a bust and two checkouts. */
const MATCH: Turn[] = [
	{ total: 60 }, // leg 1: P0 -> 41
	{ darts: [S(20), S(20), S(5)] }, // P1 -> 56
	{ darts: [S(1), D(20)] }, // P0 checks out
	{ total: 45 }, // leg 2: P1 starts -> 56
	{ total: 60 }, // P0 -> 41
	{ darts: [D(20), D(20)] }, // P1 busts on the second dart
	{ darts: [S(1), D(20)] } // P0 wins the match
];

/** What the screen shows after k presses of Undo: the match flattened into single steps. */
function expectedAfter(presses: number): Hand {
	const steps: { turns: Turn[]; pending: Dart[] }[] = [{ turns: [], pending: [] }];
	const turns: Turn[] = [];
	for (const turn of MATCH) {
		if (turn.darts) {
			for (let i = 1; i < turn.darts.length; i++) {
				steps.push({ turns: [...turns], pending: turn.darts.slice(0, i) as Dart[] });
			}
			turns.push(turn);
			steps.push({ turns: [...turns], pending: [] });
		} else {
			turns.push(turn);
			steps.push({ turns: [...turns], pending: [] });
		}
	}
	const step = steps[steps.length - 1 - presses];
	return {
		turns: step.turns.map((turn, i) => ({ id: String(i), turn })),
		pending: step.pending
	};
}

const strip = (hand: Hand) => ({
	turns: hand.turns.map((t) => t.turn),
	pending: [...hand.pending]
});

describe('undo through a whole match', () => {
	it('takes back one dart or total per press, from the end to the first dart', async () => {
		const t = table(config);
		for (const turn of MATCH) t.turn(turn);
		await t.flush();
		expect(t.base().matchFinished).toBe(true);
		expect(t.srv.rows).toHaveLength(MATCH.length);

		let presses = 0;
		while (canUndo(t)) {
			const before = strip(t);
			const r = t.undo();
			presses++;
			expect(r.removed).not.toBeNull();
			expect(strip(t)).toEqual(strip(expectedAfter(presses)));
			expect(strip(t)).not.toEqual(before);
			await t.flush();
			// The server agrees with the screen after every press.
			expect(t.srv.rows.map((r) => r.id)).toEqual(t.turns.map((x) => x.id));
		}
		expect(presses).toBe(12);
		expect(t.turns).toEqual([]);
		expect(t.pending).toEqual([]);
		expect(t.srv.rows).toEqual([]);
		expect(t.outbox.size).toBe(0);
		// Nothing left to undo, and pressing again changes nothing.
		expect(t.undo().removed).toBeNull();
	});

	it('reports a total as a whole turn and a dart as a dart', () => {
		const t = table(config);
		t.turn({ total: 60 });
		t.turn({ darts: [S(20), S(5)] });
		t.dart(S(1));
		expect(t.undo().removed).toEqual({ kind: 'dart', dart: S(1) });
		const r = t.undo();
		expect(r.removed).toEqual({ kind: 'dart', dart: S(5) });
		expect(t.pending).toEqual([S(20)]);
		t.undo();
		expect(t.undo().removed).toMatchObject({ kind: 'turn', darts: 1 });
	});

	it('cancels a queued turn instead of sending an undo', () => {
		const t = table(config);
		t.turn({ total: 60 });
		const r = t.undo();
		expect(r.queued).toBe(false);
		expect(t.outbox.size).toBe(0);
	});
});

describe('undo through a bust', () => {
	it('brings back the bust turn one dart at a time and the player carries on', async () => {
		const t = table(config);
		t.turn({ total: 60 }); // P0 -> 41
		t.turn({ total: 45 }); // P1 -> 56
		t.turn({ total: 100 }); // more than P0 has left: bust
		expect(t.base().currentSeat).toBe(1);
		expect(t.base().seats[0].remaining).toBe(41);
		await t.flush();
		t.undo();
		expect(t.base().currentSeat).toBe(0);
		expect(t.pending).toEqual([]);
		t.turn({ darts: [S(20), S(5), S(20)] }); // 41, 21, 16, then 20 more: bust on the third dart
		expect(t.base().seats[0].remaining).toBe(41);
		t.undo(); // third dart gone
		expect(t.pending).toEqual([S(20), S(5)]);
		expect(t.base().currentSeat).toBe(0);
		t.dart(D(8)); // 16 to 0 on a double: P0 wins the leg, so the new leg starts
		expect(t.base().seats[0].legs).toBe(1);
		while (canUndo(t)) t.undo();
		await t.flush();
		expect(t.srv.rows).toEqual([]);
	});
});

describe('rapid undo with the network down', () => {
	it('20 presses offline stay correct and reach the server once, in order', async () => {
		const big = makeConfig({ start: 501, outRule: 'double', legsToWin: 2 });
		const t = table(big);
		for (let i = 0; i < 24; i++) t.turn({ total: 20 });
		await t.flush();
		expect(t.srv.rows).toHaveLength(24);

		t.srv.setOnline(false);
		for (let i = 0; i < 20; i++) t.undo();
		expect(t.turns).toHaveLength(4);
		expect(t.outbox.size).toBe(20);
		await t.flush(); // still offline: nothing is sent, nothing is lost
		expect(t.srv.rows).toHaveLength(24);
		expect(t.outbox.size).toBe(20);
		expect(t.srv.calls.deletes).toBe(0);

		// Pressing on while offline keeps the local state right.
		t.undo();
		expect(t.turns).toHaveLength(3);

		t.srv.setOnline(true);
		await t.flush();
		expect(t.srv.calls.deletes).toBe(21);
		expect(t.srv.rows.map((r) => r.id)).toEqual(t.turns.map((x) => x.id));
		expect(t.outbox.size).toBe(0);
	});

	it('does not delete twice when an answer was lost and the undo is sent again', async () => {
		const t = table(config);
		t.turn({ total: 60 });
		t.turn({ total: 45 });
		await t.flush();
		t.undo();
		t.undo();
		// The first delete reaches the server but its answer is lost: the op stays queued.
		t.srv.rows.pop();
		await t.flush();
		expect(t.srv.rows.map((r) => r.id)).toEqual([]);
		expect(t.srv.calls.deletes).toBe(1);
		expect(t.outbox.size).toBe(0);
	});

	it('mixes queued turns and undos in one burst', async () => {
		const t = table(config);
		t.turn({ total: 60 });
		await t.flush();
		t.srv.setOnline(false);
		t.turn({ total: 45 });
		t.undo(); // cancels the queued turn
		t.undo(); // queues an undo for the server's turn
		t.turn({ total: 26 });
		expect(t.outbox.ops.map((o) => o.kind)).toEqual(['undo', 'turn']);
		t.srv.setOnline(true);
		await t.flush();
		expect(t.srv.rows.map((r) => r.turn)).toEqual([{ total: 26 }]);
	});
});

describe('undo after a reload', () => {
	it('restores pending darts and the outbox, then undoes on to the first dart', async () => {
		const storage = memory();
		const first = table(config, storage);
		first.turn({ total: 60 });
		await first.flush();
		first.srv.setOnline(false);
		first.turn({ darts: [S(20), S(20), S(5)] });
		first.turn({ total: 30 });
		first.dart(S(3));
		first.dart(S(2));
		const saved = JSON.stringify(first.pending); // what the scorer keeps in storage
		first.undo(); // an undo that is still waiting too
		const savedPending = JSON.stringify(first.pending);
		expect(saved).not.toBe(savedPending);

		// A reload: the server still has the first turn only, the queue comes from storage.
		const srv = server();
		srv.rows.push(...first.srv.rows);
		const second = table(config, storage, srv);
		expect(second.outbox.ops.map((o) => o.kind)).toEqual(['turn', 'turn']);
		const merged = applyQueue(srv.match(config), second.outbox.ops);
		expect(merged.dropped).toBe(0);
		second.turns = merged.turns;
		second.pending = restorePending(JSON.parse(savedPending) as Dart[], judge(101));
		// P1 is up on 101 with a pending dart restored.
		expect(second.turns).toHaveLength(3);
		while (canUndo(second)) second.undo();
		await second.flush();
		expect(second.turns).toEqual([]);
		expect(srv.rows).toEqual([]);
	});

	it('drops saved darts that no longer fit', () => {
		expect(restorePending([D(20), D(20), D(20), S(1)], judge(101))).toEqual([]);
		expect(restorePending([S(20), S(5)], judge(101))).toEqual([S(20), S(5)]);
		expect(restorePending([], judge(101))).toEqual([]);
	});

	it('keeps a complete turn that was not confirmed yet', () => {
		expect(restorePending([S(20), S(20), S(20)], judge(101))).toHaveLength(3);
	});
});
