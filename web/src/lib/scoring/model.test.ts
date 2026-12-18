import { describe, expect, it } from 'vitest';
import type { MatchOut, TurnOut } from '#lib/api/matches.ts';
import { dart, makeConfig } from '#lib/engine/x01.ts';
import type { Op } from './outbox.ts';
import { applyQueue, matchStats, serverTurns } from './model.ts';

const config = makeConfig({ start: 101, outRule: 'double', legsToWin: 2 });

function t(
	id: string,
	seat: number,
	ord: number,
	total: number,
	darts = [] as TurnOut['darts']
): TurnOut {
	return {
		id,
		seat,
		ord,
		total,
		remainingAfter: 0,
		isBust: false,
		isCheckout: false,
		dartsUsed: 3,
		darts
	};
}

function match(turns: TurnOut[]): MatchOut {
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
		legs: [{ id: 1, index: 0, setNo: null, ord: 1, starterSeat: 0, winnerSeat: null, turns }]
	};
}

const op = (id: string, seat: number, total: number, legIndex = 0): Op => ({
	kind: 'turn',
	id,
	legIndex,
	seat,
	total,
	clientTs: ''
});

describe('serverTurns', () => {
	it('uses darts when stored and the total otherwise', () => {
		const turns = serverTurns(
			match([t('a', 0, 1, 60), t('b', 1, 2, 41, [dart(20, 1), dart(1, 1), dart(20, 1)])])
		);
		expect(turns[0].turn).toEqual({ total: 60 });
		expect(turns[1].turn).toEqual({ darts: [dart(20, 1), dart(1, 1), dart(20, 1)] });
	});
});

describe('applyQueue', () => {
	const server = match([t('a', 0, 1, 60)]);

	it('appends queued turns that fit', () => {
		const r = applyQueue(server, [op('b', 1, 30), op('c', 0, 20)]);
		expect(r.turns.map((x) => x.id)).toEqual(['a', 'b', 'c']);
		expect(r.dropped).toBe(0);
	});

	it('skips turns the server already has', () => {
		const r = applyQueue(server, [op('a', 0, 60), op('b', 1, 30)]);
		expect(r.turns.map((x) => x.id)).toEqual(['a', 'b']);
		expect(r.ops.map((x) => x.id)).toEqual(['b']);
	});

	it('drops a turn from the wrong seat and everything after it', () => {
		const r = applyQueue(server, [op('b', 0, 30), op('c', 1, 20)]);
		expect(r.turns.map((x) => x.id)).toEqual(['a']);
		expect(r.ops).toEqual([]);
		expect(r.dropped).toBe(2);
	});

	it('drops a turn for another leg', () => {
		expect(applyQueue(server, [op('b', 1, 30, 1)]).dropped).toBe(1);
	});

	it('applies a queued undo of the last turn', () => {
		const undo: Op = { kind: 'undo', id: 'u', turnId: 'a' };
		const r = applyQueue(server, [undo, op('b', 0, 45)]);
		expect(r.turns.map((x) => x.id)).toEqual(['b']);
	});

	it('ignores an undo that the server already carried out', () => {
		const undo: Op = { kind: 'undo', id: 'u', turnId: 'gone' };
		const r = applyQueue(server, [undo]);
		expect(r.turns.map((x) => x.id)).toEqual(['a']);
		expect(r.ops).toEqual([]);
	});
});

describe('matchStats', () => {
	it('averages over darts, counts busts as zero and finds the best checkout', () => {
		const stats = matchStats(config, 2, [
			{ total: 60 }, // P0: 41 left
			{ total: 100 }, // P1: 1 left? no, 101-100=1 is a bust under double out
			{ darts: [dart(1, 1), dart(20, 1), dart(20, 1)] }, // P0 41 -> 0? 41-41 = 0 but last dart is a single: bust
			{ total: 45 }
		]);
		expect(stats[0].points).toBe(60);
		expect(stats[0].darts).toBe(6);
		expect(stats[0].average).toBeCloseTo(30);
		expect(stats[1].points).toBe(45);
		expect(stats[1].highestTurn).toBe(45);
		expect(stats[0].bestCheckout).toBeNull();
	});

	it('records a checkout and its leg', () => {
		const stats = matchStats(config, 2, [
			{ total: 60 },
			{ total: 10 },
			{ darts: [dart(1, 1), dart(20, 2)] }
		]);
		expect(stats[0].legsWon).toBe(1);
		expect(stats[0].bestCheckout).toBe(41);
		expect(stats[0].highestTurn).toBe(60);
	});
});

describe('last turn', () => {
	const last = (turns: Parameters<typeof matchStats>[2]) =>
		matchStats(config, 2, turns).map((s) => s.last);

	it('is empty before the first turn', () => {
		expect(last([])).toEqual([null, null]);
	});
	it('keeps the darts and the points of the newest turn of each seat', () => {
		const darts = [dart(20, 1), dart(5, 1), dart(1, 1)];
		expect(last([{ total: 41 }, { darts }, { total: 20 }])).toEqual([
			{ scored: 20, isBust: false, darts: [] },
			{ scored: 26, isBust: false, darts }
		]);
	});
	it('scores nothing for a bust', () => {
		expect(last([{ total: 60 }, { total: 0 }, { total: 60 }])[0]).toEqual({
			scored: 0,
			isBust: true,
			darts: []
		});
	});
	it('still shows the checkout after the next leg has started', () => {
		expect(last([{ total: 61 }, { total: 0 }, { total: 40 }])[0]).toMatchObject({ scored: 40 });
	});
});
