import { describe, expect, it, vi } from 'vitest';
import { createApi } from './client.ts';
import {
	canDeleteMatch,
	deleteMatch,
	createMatch,
	failureMessage,
	getMatch,
	listMatches,
	type CreateMatchBody,
	type LooseClient
} from './matches.ts';

const origin = 'http://localhost';

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

function setup(respond: (request: Request) => Response | Promise<Response>) {
	const calls: Request[] = [];
	const fetch = vi.fn(async (request: Request) => {
		calls.push(request);
		return respond(request);
	});
	const client = createApi({
		baseUrl: origin,
		fetch,
		readCookie: () => 'tok'
	}) as unknown as LooseClient;
	return { client, calls };
}

const body: CreateMatchBody = {
	mode: 'x01',
	config: { start: 501, inRule: 'straight', outRule: 'double', legsToWin: 2, setsToWin: null },
	playerIds: [3, 1],
	leagueId: null
};

describe('createMatch', () => {
	it('posts the body with the CSRF header', async () => {
		const { client, calls } = setup(() => json({ id: 'm1', legs: [] }, 201));
		const result = await createMatch(body, client);
		expect(result).toMatchObject({ ok: true, data: { id: 'm1' } });
		expect(calls[0].method).toBe('POST');
		expect(new URL(calls[0].url).pathname).toBe('/api/v1/matches');
		expect(calls[0].headers.get('X-CSRFToken')).toBe('tok');
		expect(await calls[0].json()).toEqual(body);
	});

	it('shows the API message for a rejected league', async () => {
		const { client } = setup(() => json({ detail: 'Ann is not in this league.' }, 400));
		expect(await createMatch(body, client)).toEqual({
			ok: false,
			message: 'Ann is not in this league.',
			status: 400
		});
	});

	it('says plainly when the server has no matches yet', async () => {
		const { client } = setup(() => json({ detail: 'Not Found' }, 404));
		const result = await createMatch(body, client);
		expect(result).toMatchObject({ ok: false, status: 404 });
		if (!result.ok) expect(result.message).toMatch(/not available/);
	});

	it('maps a network failure', async () => {
		const client = createApi({
			baseUrl: origin,
			readCookie: () => 'tok',
			fetch: () => Promise.reject(new TypeError('offline'))
		}) as unknown as LooseClient;
		const result = await createMatch(body, client);
		expect(result).toMatchObject({ ok: false, status: null });
	});
});

describe('listMatches', () => {
	it.each([
		[{}, ''],
		[{ status: 'live', playerId: 4 }, 'status=live&playerId=4'],
		[{ limit: 8 }, 'limit=8'],
		[{ leagueId: undefined, limit: 8 }, 'limit=8']
	] as const)('query %j', async (query, expected) => {
		const { client, calls } = setup(() => json([]));
		const result = await listMatches({ ...query }, client);
		expect(result).toEqual({ ok: true, data: [] });
		expect(new URL(calls[0].url).search.replace(/^\?/, '')).toBe(expected);
		expect(calls[0].headers.get('X-CSRFToken')).toBeNull();
	});
});

describe('getMatch', () => {
	it('requests one match by id', async () => {
		const { client, calls } = setup(() => json({ id: 'abc' }));
		const result = await getMatch('abc', client);
		expect(result).toMatchObject({ ok: true });
		expect(new URL(calls[0].url).pathname).toBe('/api/v1/matches/abc');
	});
});

describe('failureMessage', () => {
	it.each([
		[404, undefined, /not available/],
		[403, undefined, /not allowed/],
		[500, undefined, /problem/],
		[409, { detail: 'Already finished.' }, /^Already finished\.$/],
		[422, {}, /^fallback$/]
	] as const)('%s', (status, error, expected) => {
		expect(failureMessage(status, error, 'fallback')).toMatch(expected);
	});
});

describe('deleteMatch', () => {
	it('sends a DELETE and answers null on success', async () => {
		const { client, calls } = setup(() => new Response(null, { status: 204 }));
		expect(await deleteMatch(7, client)).toBeNull();
		expect(calls[0].method).toBe('DELETE');
		expect(new URL(calls[0].url).pathname).toBe('/api/v1/matches/7');
	});
	it('passes on why the server refused', async () => {
		const { client } = setup(
			() =>
				new Response(JSON.stringify({ detail: 'Not yours.' }), {
					status: 403,
					headers: { 'Content-Type': 'application/json' }
				})
		);
		expect(await deleteMatch(7, client)).toBe('Not yours.');
	});
});

describe('canDeleteMatch', () => {
	it.each([
		['the starter', { createdById: 1 }, { id: 1, isStaff: false }, true],
		['someone else', { createdById: 1 }, { id: 2, isStaff: false }, false],
		['staff', { createdById: 1 }, { id: 2, isStaff: true }, true],
		['an imported match', { createdById: null }, { id: 2, isStaff: false }, false],
		['nobody signed in', { createdById: null }, null, false]
	] as const)('%s', (_name, match, user, expected) => {
		expect(canDeleteMatch(match, user)).toBe(expected);
	});
});
