import { beforeEach, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/client.ts';
import { createOutbox, type Result } from './outbox.svelte.ts';

const result = { playerId: 1, drill: 'bobs27', darts: [], finishedAt: '' } as unknown as Result;

function setup(answers: (number | 'down')[]) {
	const calls: string[] = [];
	const api = createApi({
		baseUrl: 'http://test',
		readCookie: () => 'token',
		fetch: async (request) => {
			calls.push(`${request.method} ${request.url.split('/').at(-1)}`);
			const status = answers.shift() ?? 200;
			if (status === 'down') throw new TypeError('no connection');
			return new Response(status === 204 ? null : '{"detail":"No."}', {
				status,
				headers: { 'Content-Type': 'application/json' }
			});
		}
	});
	return { calls, outbox: createOutbox(api) };
}

beforeEach(() => {
	const data = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => data.set(k, v),
		removeItem: (k: string) => data.delete(k)
	});
	vi.useFakeTimers();
});

it('sends a game once', async () => {
	const { outbox, calls } = setup([200]);
	await outbox.put('a', result);
	expect([outbox.waiting, calls]).toEqual([0, ['PUT a']]);
});

it('keeps it while the server is away, also over a reload, and tries again', async () => {
	const { outbox, calls } = setup(['down', 503, 401]);
	await outbox.put('a', result);
	expect(outbox.has('a')).toBe(true);
	expect(setup([]).outbox.waiting).toBe(1);
	for (let i = 0; i < 3; i++) await vi.advanceTimersByTimeAsync(10_000);
	expect([outbox.waiting, calls.length]).toEqual([0, 4]);
});

it('only sends the last word on a game', async () => {
	const { outbox, calls } = setup(['down', 204]);
	await outbox.put('a', result);
	await outbox.put('a', null);
	expect([outbox.waiting, calls]).toEqual([0, ['PUT a', 'DELETE a']]);
});

it('takes a game back that is just being sent', async () => {
	const { outbox, calls } = setup([200, 204]);
	const first = outbox.put('a', result);
	void outbox.put('a', null);
	await first;
	expect([outbox.waiting, calls]).toEqual([0, ['PUT a', 'DELETE a']]);
});

it('gives up what the server refuses and says why', async () => {
	const { outbox } = setup([400, 200]);
	await outbox.put('a', result);
	expect([outbox.waiting, outbox.problem]).toEqual([0, 'No.']);
	await outbox.put('b', result);
	expect(outbox.problem).toBe('');
});
