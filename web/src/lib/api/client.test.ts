import { describe, expect, it, vi } from 'vitest';
import { cookieValue, createApi, errorText } from './client.ts';

const origin = 'http://localhost';

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

describe('cookieValue', () => {
	it.each([
		['csrftoken=abc', 'abc'],
		['a=1; csrftoken=abc; b=2', 'abc'],
		['xcsrftoken=nope', undefined],
		['', undefined],
		['csrftoken=a%20b', 'a b']
	] as const)('%j -> %j', (cookies, expected) => {
		expect(cookieValue(cookies, 'csrftoken')).toBe(expected);
	});
});

describe('errorText', () => {
	it.each([
		[{ detail: 'Wrong username or password.' }, 'Wrong username or password.'],
		[{ detail: '' }, 'fallback'],
		[{ detail: 5 }, 'fallback'],
		[undefined, 'fallback'],
		['text', 'fallback']
	] as const)('%j', (error, expected) => {
		expect(errorText(error, 'fallback')).toBe(expected);
	});
});

describe('csrf header', () => {
	it.each([
		['GET', false],
		['POST', true],
		['PATCH', true]
	] as const)('%s sends the header: %s', async (method, expected) => {
		const fetch = vi.fn(async (...args: [Request]) => (void args, json({})));
		const api = createApi({ baseUrl: origin, fetch, readCookie: () => 'tok123' });

		if (method === 'GET') await api.GET('/api/v1/me');
		else if (method === 'POST') {
			await api.POST('/api/v1/auth/login', { body: { username: 'a', password: 'b' } });
		} else await api.PATCH('/api/v1/me/player', { body: { nickname: 'x' } });

		const request = fetch.mock.calls[0][0] as unknown as Request;
		expect(request.method).toBe(method);
		expect(request.headers.get('X-CSRFToken')).toBe(expected ? 'tok123' : null);
		expect(request.credentials).toBe('same-origin');
	});

	it('fetches a token first when the cookie is missing', async () => {
		let cookie: string | undefined;
		const fetch = vi.fn(async (request: Request) => {
			if (request.url.endsWith('/api/v1/auth/csrf')) {
				cookie = 'fresh';
				return json({ csrfToken: 'fresh' });
			}
			return json({});
		});
		const api = createApi({ baseUrl: origin, fetch, readCookie: () => cookie });

		await api.POST('/api/v1/auth/logout');

		expect(fetch.mock.calls.map(([r]) => new URL(r.url).pathname)).toEqual([
			'/api/v1/auth/csrf',
			'/api/v1/auth/logout'
		]);
		expect(fetch.mock.calls[1][0].headers.get('X-CSRFToken')).toBe('fresh');
	});
});

describe('401 handling', () => {
	it('calls onUnauthorized for a 401', async () => {
		const onUnauthorized = vi.fn();
		const fetch = vi.fn(async () => json({ detail: 'Unauthorized' }, 401));
		const api = createApi({ baseUrl: origin, fetch, onUnauthorized });

		const { response } = await api.GET('/api/v1/me');

		expect(response.status).toBe(401);
		expect(onUnauthorized).toHaveBeenCalledTimes(1);
	});

	it.each([200, 400, 403, 404, 500])('does not call it for %i', async (status) => {
		const onUnauthorized = vi.fn();
		const fetch = vi.fn(async () => json({ detail: 'x' }, status));
		const api = createApi({ baseUrl: origin, fetch, onUnauthorized });

		await api.GET('/api/v1/me');

		expect(onUnauthorized).not.toHaveBeenCalled();
	});
});
