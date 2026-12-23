import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchOut, TurnBody } from '#lib/api/matches.ts';
import { demoMatch } from './demo.ts';
import { outboxKey, savedMatch, saveMatch } from './saved.ts';
import { Scorer } from './scorer.svelte.ts';

/** A server with one match, whose connection can be cut. */
const server = vi.hoisted(() => ({
	mode: 'up' as 'up' | 'down' | 'silent',
	match: null as unknown,
	posted: [] as string[]
}));

const append = (match: MatchOut, body: TurnBody): MatchOut => {
	const leg = match.legs[0];
	const mine = leg.turns.filter((t) => t.seat === body.seat);
	const before = mine.at(-1)?.remainingAfter ?? 501;
	const turn = {
		id: body.id,
		seat: body.seat,
		ord: leg.turns.length + 1,
		total: body.total!,
		remainingAfter: before - body.total!,
		isBust: false,
		isCheckout: false,
		dartsUsed: 3,
		darts: []
	};
	return { ...match, legs: [{ ...leg, turns: [...leg.turns, turn] }] };
};

vi.mock('#lib/api/watch.ts', () => ({
	getLink: async () => (server.mode === 'up' ? 'token' : undefined),
	sendDarts: async () => {}
}));

vi.mock('#lib/api/matches.ts', () => ({
	getMatch: () => {
		if (server.mode === 'silent') return new Promise(() => {});
		if (server.mode === 'down') {
			return Promise.resolve({ ok: false, status: null, message: 'No server.' });
		}
		return Promise.resolve(
			server.match ? { ok: true, data: server.match } : { ok: false, status: 404, message: 'Gone.' }
		);
	},
	postTurn: async (_: number, body: TurnBody) => {
		if (server.mode !== 'up') throw new TypeError('offline');
		server.posted.push(body.id);
		server.match = append(server.match as MatchOut, body);
		return { status: 'ok', match: server.match };
	}
}));

const ID = 12;

function fresh(): MatchOut {
	const match = demoMatch(2);
	return {
		...match,
		id: ID,
		legs: [{ id: 1, index: 0, setNo: null, ord: 1, starterSeat: 0, winnerSeat: null, turns: [] }]
	};
}

async function open(offline = false) {
	const scorer = new Scorer(ID);
	const loading = scorer.load(offline);
	await vi.advanceTimersByTimeAsync(3500);
	await loading;
	return scorer;
}

function score(scorer: Scorer, total: number) {
	for (const digit of String(total)) scorer.pressDigit(Number(digit));
	scorer.enterTotal();
}

describe('a match without a connection', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		localStorage.clear();
		Object.assign(server, { mode: 'up', match: fresh(), posted: [] });
	});
	afterEach(() => void vi.useRealTimers());

	it('is saved with every turn the server took', async () => {
		const s = await open();
		score(s, 60);
		await vi.advanceTimersByTimeAsync(10);
		expect(savedMatch(ID)?.legs[0].turns.map((t) => t.total)).toEqual([60]);
		expect(localStorage.getItem(outboxKey(ID))).toBeNull();
		s.dispose();
	});

	it.each(['down', 'silent'] as const)('opens from the device (%s) and goes on', async (mode) => {
		const first = await open();
		score(first, 60);
		await vi.advanceTimersByTimeAsync(10);
		server.mode = mode;
		score(first, 45);
		await vi.advanceTimersByTimeAsync(10);
		first.dispose();

		const s = await open();
		expect(s.status).toBe('ready');
		expect(s.sync).toBe('offline');
		expect(s.turns.map((t) => t.turn.total)).toEqual([60, 45]);
		score(s, 100);
		expect(s.queued).toBe(2);
		s.dispose();
	});

	it('sends everything in order once the server is back, each turn once', async () => {
		saveMatch(fresh());
		server.mode = 'down';
		const s = await open(true);
		score(s, 60);
		score(s, 45);
		score(s, 100);
		await vi.advanceTimersByTimeAsync(20_000);
		expect(server.posted).toEqual([]);
		expect(s.queued).toBe(3);

		server.mode = 'up';
		await vi.advanceTimersByTimeAsync(6000);
		expect(server.posted).toEqual(s.turns.map((t) => t.id));
		expect(s.sync).toBe('saved');
		expect(s.notice).toBe('');
		expect(s.link).toBe('token');
		expect(savedMatch(ID)?.legs[0].turns).toHaveLength(3);
		s.dispose();
	});

	it('takes over the scores of the server when the match went on elsewhere', async () => {
		saveMatch(fresh());
		server.mode = 'down';
		const s = await open(true);
		score(s, 60);
		server.match = append(fresh(), { id: 'other', legIndex: 0, seat: 0, total: 100 });
		server.mode = 'up';
		await vi.advanceTimersByTimeAsync(6000);
		expect(s.turns.map((t) => t.id)).toEqual(['other']);
		expect(s.queued).toBe(0);
		expect(server.posted).toEqual([]);
		expect(s.notice).toContain('changed on the server');
		s.dispose();
	});

	it('says so when the match was deleted meanwhile', async () => {
		saveMatch(fresh());
		server.mode = 'down';
		const s = await open(true);
		server.match = null;
		server.mode = 'up';
		await vi.advanceTimersByTimeAsync(6000);
		expect(s.status).toBe('failed');
		expect(savedMatch(ID)).toBeNull();
		s.dispose();
	});

	it('stops asking once the screen is closed', async () => {
		saveMatch(fresh());
		server.mode = 'down';
		const s = await open(true);
		score(s, 60);
		s.dispose();
		server.mode = 'up';
		await vi.advanceTimersByTimeAsync(20_000);
		expect(server.posted).toEqual([]);
	});

	it('without a copy it cannot open', async () => {
		server.mode = 'down';
		const s = await open();
		expect(s.status).toBe('failed');
	});
});
