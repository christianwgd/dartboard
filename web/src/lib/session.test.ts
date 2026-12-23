import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/api/default.ts', () => ({ api: {}, onSessionExpired: () => {} }));

import { createApi } from '#lib/api/client.ts';
import { createSession, displayNameFor, type Me } from './session.svelte.ts';

const origin = 'http://localhost';

const me: Me = {
	id: 1,
	username: 'sam',
	firstName: 'Samuel',
	lastName: 'Miller',
	isStaff: false,
	player: { id: 7, displayName: 'Sammy', nickname: 'Sammy', avatarUrl: null, isActive: true }
};

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

type Handler = (request: Request) => Response | Promise<Response>;

function setup(handler: Handler) {
	const fetch = vi.fn(async (request: Request) => handler(request));
	const api = createApi({ baseUrl: origin, fetch, readCookie: () => 'tok' });
	return { fetch, session: createSession(api) };
}

describe('displayNameFor', () => {
	it('prefers the player, then first name, then username', () => {
		expect(displayNameFor(me)).toBe('Sammy');
		expect(displayNameFor({ ...me, player: null })).toBe('Samuel');
		expect(displayNameFor({ ...me, player: null, firstName: '' })).toBe('sam');
	});
});

describe('session.load', () => {
	it('is signed in when /me answers', async () => {
		const { session } = setup(() => json(me));
		expect(session.status).toBe('unknown');
		await session.load();
		expect(session.status).toBe('in');
		expect(session.displayName).toBe('Sammy');
	});

	it('is signed out on 401', async () => {
		const { session } = setup(() => json({ detail: 'Unauthorized' }, 401));
		await session.load();
		expect(session.status).toBe('out');
		expect(session.user).toBeNull();
	});

	it.each([500, 502, 503])('is offline, not signed out, on %i', async (status) => {
		const { session } = setup(() => new Response('down', { status }));
		await session.load();
		expect(session.status).toBe('offline');
	});

	it('is offline while there is no answer, and signed in when it comes late', async () => {
		vi.useFakeTimers();
		const { session } = setup(
			() => new Promise((resolve) => setTimeout(() => resolve(json(me)), 5000))
		);
		const loading = session.load();
		await vi.advanceTimersByTimeAsync(3100);
		await loading;
		expect(session.status).toBe('offline');
		await vi.advanceTimersByTimeAsync(3000);
		expect(session.status).toBe('in');
		vi.useRealTimers();
	});

	it('is offline when the request fails', async () => {
		const { session } = setup(() => {
			throw new TypeError('network');
		});
		await session.load();
		expect(session.status).toBe('offline');
	});
});

describe('session.login', () => {
	beforeEach(() => vi.clearAllMocks());

	it('stores the user and sends the credentials', async () => {
		const { session, fetch } = setup(() => json(me));
		expect(await session.login('sam', 'pw')).toBeNull();
		expect(session.status).toBe('in');
		const request = fetch.mock.calls[0][0];
		expect(new URL(request.url).pathname).toBe('/api/v1/auth/login');
		expect(await request.json()).toEqual({ username: 'sam', password: 'pw' });
		expect(request.headers.get('X-CSRFToken')).toBe('tok');
	});

	it('returns the message from the API on failure', async () => {
		const { session } = setup(() => json({ detail: 'Wrong username or password.' }, 400));
		expect(await session.login('sam', 'nope')).toBe('Wrong username or password.');
		expect(session.status).toBe('unknown');
	});

	it('returns a connection message when the server is unreachable', async () => {
		const { session } = setup(() => {
			throw new TypeError('network');
		});
		expect(await session.login('a', 'b')).toMatch(/cannot be reached/);
	});
});

describe('session.logout', () => {
	it('clears the user even if the request fails', async () => {
		let fail = false;
		const { session } = setup(() => {
			if (fail) throw new TypeError('network');
			return json(me);
		});
		await session.login('sam', 'pw');
		fail = true;
		await session.logout();
		expect(session.user).toBeNull();
		expect(session.status).toBe('out');
	});
});

describe('session.setNickname', () => {
	it('sends null for blank text and keeps the returned player', async () => {
		const { session, fetch } = setup((request) =>
			request.method === 'PATCH'
				? json({ id: 7, displayName: 'Samuel', nickname: null, avatarUrl: null })
				: json(me)
		);
		await session.login('sam', 'pw');
		expect(await session.setNickname('   ')).toBeNull();
		const patch = fetch.mock.calls.find(([r]) => r.method === 'PATCH')![0];
		expect(await patch.json()).toEqual({ nickname: null });
		expect(session.displayName).toBe('Samuel');
	});

	it('returns the API message on failure', async () => {
		const { session } = setup((request) =>
			request.method === 'PATCH' ? json({ detail: 'Not Found' }, 404) : json(me)
		);
		await session.login('sam', 'pw');
		expect(await session.setNickname('x')).toBe('Not Found');
		expect(session.displayName).toBe('Sammy');
	});
});

describe('session.loadLeagues', () => {
	it('keeps an empty list as empty, not as unknown', async () => {
		const { session } = setup(() => json([]));
		expect(session.leagues).toBeNull();
		expect(await session.loadLeagues()).toBe(true);
		expect(session.leagues).toEqual([]);
	});

	it('stays unknown when the request fails', async () => {
		const { session } = setup(() => json({ detail: 'Unauthorized' }, 401));
		expect(await session.loadLeagues()).toBe(false);
		expect(session.leagues).toBeNull();
	});
});

describe('session.expire', () => {
	it('forgets the user so the shell sends them to the login page', async () => {
		const { session } = setup(() => json(me));
		await session.load();
		expect(session.status).toBe('in');
		session.expire();
		expect(session.status).toBe('out');
		expect(session.user).toBeNull();
		expect(session.leagues).toBeNull();
	});

	it('does nothing when nobody was signed in', () => {
		const { session } = setup(() => json(me));
		session.expire();
		expect(session.status).toBe('unknown');
	});
});
