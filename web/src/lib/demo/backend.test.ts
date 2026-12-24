import { describe, expect, it } from 'vitest';
import type { Achievement, Award } from '#lib/achievements.ts';
import type { MatchDetail, MatchSummary } from '#lib/api/matches.ts';
import type { Player } from '#lib/session.svelte.ts';
import { DemoBackend, freshen } from './backend.ts';

const player = (
	id: number,
	displayName: string,
	computerAverage: number | null = null
): Player => ({
	id,
	nickname: null,
	displayName,
	avatarUrl: null,
	isActive: true,
	favouriteDouble: null,
	computerAverage
});

const regular = (value: number, level: number): Achievement =>
	({
		key: 'matches',
		name: 'Regular',
		group: 'At the oche',
		glyph: 'x',
		kind: 'count',
		goals: [1, 25],
		texts: ['Play a match', 'Play 25 matches'],
		value,
		level,
		earned: Array(level).fill('2026-01-01T10:00:00Z'),
		holders: level ? [{ playerId: 1, level }] : [],
		matchId: null
	}) as unknown as Achievement;

const X01 = { start: 301, inRule: 'straight', outRule: 'double', legsToWin: 1, setsToWin: null };

function demo() {
	const backend = new DemoBackend({
		at: '2026-01-01T12:00:00Z',
		answers: {
			'/me': { id: 1 },
			'/players': [player(1, 'Anni'), player(2, 'Ben')],
			'/computers': [player(3, 'Pub Pete', 45), player(4, 'Club Clara', 60)],
			'/leagues': [],
			'/matches?limit=100': [
				{ id: 9, status: 'done', createdAt: '2026-01-01T11:00:00Z', players: [], league: null }
			],
			'/matches/9': { id: 9, status: 'done', legs: [] },
			'/achievements/latest?limit=20': [],
			'/achievements/players/1': [regular(24, 1)],
			'/achievements/players/2': [regular(3, 1)],
			'/achievements/players/3': [regular(0, 0)],
			'/training/players/3': { playerId: 3, sessions: [], doubles: [] },
			'/stats/players/3/trend?&metric=avg&bucket=match': []
		}
	});
	const ask = async <T>(method: string, address: string, body?: unknown) => {
		const url = new URL(address, 'http://demo');
		const response = backend.answer(method, url.pathname, url.searchParams, body);
		const text = await response.text();
		return { status: response.status, data: (text ? JSON.parse(text) : null) as T };
	};
	const start = async (playerIds: number[], mode = 'x01', config: object = X01) =>
		(await ask<MatchDetail>('POST', '/matches', { mode, config, playerIds, leagueId: null })).data;
	let turns = 0;
	const total = (match: MatchDetail, seat: number, points: number, id = `t${++turns}`) =>
		ask<MatchDetail>('POST', `/matches/${match.id}/turns`, {
			id,
			legIndex: 0,
			seat,
			total: points
		});
	return { ask, start, total };
}

describe('the demo backend', () => {
	it('plays a match to the end and hands out the medal', async () => {
		const { ask, start, total } = demo();
		const match = await start([1, 2]);
		expect(match.id).toBe(10);
		await total(match, 0, 180);
		await total(match, 1, 60);
		const { data } = await total(match, 0, 121);
		expect(data).toMatchObject({ status: 'done', winnerPlayerId: 1 });
		expect(data.players.map((p) => p.legsWon)).toEqual([1, 0]);
		expect(data.legs[0].turns.map((t) => t.remainingAfter)).toEqual([121, 241, 0]);
		const awards = await ask<Award[]>('GET', '/matches/10/achievements');
		expect(awards.data).toMatchObject([{ playerId: 1, key: 'matches', level: 2 }]);
		const mine = await ask<Achievement[]>('GET', '/achievements/players/1');
		expect(mine.data[0]).toMatchObject({ value: 25, level: 2 });
	});

	it('takes back the finish, and the medal with it', async () => {
		const { ask, start, total } = demo();
		const match = await start([1]);
		await total(match, 0, 180);
		await total(match, 0, 121);
		const { data } = await ask<MatchDetail>('DELETE', '/matches/10/turns/last');
		expect(data).toMatchObject({ status: 'live', winnerPlayerId: null, finishedAt: null });
		expect((await ask('GET', '/matches/10/achievements')).data).toEqual([]);
	});

	it('takes a turn once and refuses one out of order', async () => {
		const { start, total } = demo();
		const match = await start([1, 2]);
		await total(match, 0, 60, 'same');
		const again = await total(match, 0, 60, 'same');
		expect(again.status).toBe(200);
		expect(again.data.legs[0].turns).toHaveLength(1);
		expect((await total(match, 0, 60)).status).toBe(409);
	});

	it('marks a bust, but not the darts before a double in', async () => {
		const { ask, start } = demo();
		const match = await start([1], 'x01', { ...X01, start: 101, inRule: 'double' });
		const throwIt = async (id: string, darts: object[]) =>
			(
				await ask<MatchDetail>('POST', `/matches/${match.id}/turns`, {
					id,
					legIndex: 0,
					seat: 0,
					darts
				})
			).data.legs[0].turns;
		const twenty = { segment: 20, multiplier: 1 };
		expect((await throwIt('a', [twenty, twenty, twenty]))[0]).toMatchObject({
			isBust: false,
			total: 0
		});
		const treble = { segment: 20, multiplier: 3 };
		const turns = await throwIt('b', [{ segment: 20, multiplier: 2 }, treble]);
		expect(turns[1]).toMatchObject({ isBust: true, remainingAfter: 101 });
	});

	it('lists and deletes matches, the samples included', async () => {
		const { ask, start } = demo();
		await start([1, 3]);
		const ids = async () => (await ask<MatchSummary[]>('GET', '/matches')).data.map((m) => m.id);
		expect(await ids()).toEqual([10, 9]);
		expect((await ask('DELETE', '/matches/9')).status).toBe(204);
		expect(await ids()).toEqual([10]);
		expect((await ask('GET', '/matches/9')).status).toBe(404);
	});

	it('adds players and computers, who have no statistics yet', async () => {
		const { ask, start } = demo();
		const { data } = await ask<Player>('POST', '/players', { firstName: 'Zoe' });
		expect(data).toMatchObject({ id: 5, displayName: 'Zoe' });
		const computer = await ask<Player>('POST', '/computers', { average: 52 });
		expect(computer.data.displayName).toBe('Computer 52');
		expect((await ask<Player>('POST', '/computers', { average: 45 })).data.id).toBe(3);
		expect((await start([5, 6])).players.map((p) => p.computerAverage)).toEqual([null, 52]);
		expect((await ask('GET', '/stats/players/5/trend?metric=avg&bucket=match')).data).toEqual([]);
	});

	it('says so when something needs the server', async () => {
		const { ask } = demo();
		expect(await ask('POST', '/matches/9/watch-link')).toEqual({
			status: 400,
			data: { detail: 'This does not work in the demo.' }
		});
	});
});

it('moves the dates of the samples by whole days', () => {
	const text = JSON.stringify({
		at: '2026-01-01T12:00:00Z',
		answers: { a: '2025-12-31T20:15:00Z' }
	});
	const moved = freshen(text, Date.parse('2026-01-11T18:00:00Z'));
	expect(moved.answers.a).toBe('2026-01-10T20:15:00.000Z');
});

it('keeps training games of the visit until they are deleted', async () => {
	const { ask } = demo();
	const miss = { segment: 0, multiplier: 0 };
	await ask('PUT', '/training/sessions/a', {
		playerId: 2,
		drill: 'bobs27',
		darts: Array(15).fill(miss),
		finishedAt: '2026-01-01T12:00:00Z'
	});
	type Sessions = { sessions: { score: number }[] };
	const list = async (id: number) =>
		(await ask<Sessions>('GET', `/training/players/${id}`)).data.sessions;
	expect((await list(2)).map((s) => s.score)).toEqual([0]);
	expect(await list(1)).toEqual([]);
	await ask('DELETE', '/training/sessions/a');
	expect(await list(2)).toEqual([]);
});
