// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';

vi.mock('./default.ts', () => ({ api: {} }));

import { createApi } from './client.ts';
import { createLeague, createPlayer, deletePlayer, failure, uploadAvatar } from './people.ts';

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

function clientFor(handler: (request: Request) => Response | Promise<Response>) {
	const fetch = vi.fn(async (request: Request) => handler(request));
	return { fetch, api: createApi({ baseUrl: 'http://localhost', fetch, readCookie: () => 'tok' }) };
}

describe('failure', () => {
	const cases: [number, unknown, string][] = [
		[400, { detail: 'This username is already taken.' }, 'This username is already taken.'],
		[409, { detail: 'Deactivate them instead.' }, 'Deactivate them instead.'],
		[403, {}, 'fallback'],
		[500, { detail: 'boom' }, 'The server had a problem. Try again in a moment.'],
		[401, undefined, 'You were signed out. Sign in again.']
	];
	for (const [status, error, expected] of cases) {
		it(`${status}`, () => expect(failure(status, error, 'fallback')).toBe(expected));
	}
});

describe('calls', () => {
	it('sends the body with the CSRF header and returns the data', async () => {
		const { api, fetch } = clientFor(() => json({ id: 3 }, 201));
		const result = await createPlayer({ firstName: 'Max' }, api);
		expect(result).toEqual({ ok: true, data: { id: 3 } });
		const request = fetch.mock.calls[0][0];
		expect(request.method).toBe('POST');
		expect(request.headers.get('X-CSRFToken')).toBe('tok');
		expect(await request.json()).toEqual({ firstName: 'Max' });
	});

	it('turns a refusal into the message from the server', async () => {
		const { api } = clientFor(() => json({ detail: 'Please enter a league name.' }, 400));
		expect(await createLeague({}, api)).toEqual({
			ok: false,
			message: 'Please enter a league name.',
			status: 400
		});
	});

	it('treats 204 as success', async () => {
		const { api } = clientFor(() => new Response(null, { status: 204 }));
		expect((await deletePlayer(4, api)).ok).toBe(true);
	});

	it('reports a missing network plainly', async () => {
		const { api } = clientFor(() => {
			throw new TypeError('offline');
		});
		const result = await deletePlayer(4, api);
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.status).toBeNull();
			expect(result.message).toContain('cannot be reached');
		}
	});

	it('uploads the picture as multipart form data', async () => {
		const { api, fetch } = clientFor(() => json({ id: 2 }));
		const file = new File([new Uint8Array([1, 2, 3])], 'me.png', { type: 'image/png' });
		await uploadAvatar(2, file, api);
		const request = fetch.mock.calls[0][0];
		expect(request.url).toBe('http://localhost/api/v1/players/2/avatar');
		expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/);
		expect(request.headers.get('X-CSRFToken')).toBe('tok');
		const form = await request.formData();
		expect((form.get('file') as File).name).toBe('me.png');
	});
});
