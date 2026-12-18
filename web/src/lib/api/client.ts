import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema.d.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);
const CSRF_COOKIE = 'csrftoken';
const CSRF_URL = '/api/v1/auth/csrf';

export type FetchLike = (input: Request) => Promise<Response>;

export interface ApiOptions {
	/** Origin prefix for requests; empty means the page's own origin. */
	baseUrl?: string;
	fetch?: FetchLike;
	/** Returns the current csrftoken cookie value, if any. */
	readCookie?: () => string | undefined;
	/** Called once for every 401 response (the session ended or never began). */
	onUnauthorized?: () => void;
}

/** Reads one cookie from a `document.cookie` style string. */
export function cookieValue(cookies: string, name: string): string | undefined {
	for (const part of cookies.split(';')) {
		const index = part.indexOf('=');
		if (index === -1) continue;
		if (part.slice(0, index).trim() === name) {
			return decodeURIComponent(part.slice(index + 1).trim());
		}
	}
	return undefined;
}

function browserCookie(): string | undefined {
	return typeof document === 'undefined' ? undefined : cookieValue(document.cookie, CSRF_COOKIE);
}

export function createMiddleware(options: ApiOptions = {}): Middleware {
	const readCookie = options.readCookie ?? browserCookie;
	const baseUrl = options.baseUrl ?? '';
	const send: FetchLike = options.fetch ?? ((request) => globalThis.fetch(request));

	async function csrfToken(): Promise<string | undefined> {
		const existing = readCookie();
		if (existing) return existing;
		// No cookie yet (first visit): this call makes the server set it.
		try {
			await send(new Request(`${baseUrl}${CSRF_URL}`, { credentials: 'same-origin' }));
		} catch {
			return undefined;
		}
		return readCookie();
	}

	return {
		async onRequest({ request }) {
			if (!SAFE_METHODS.has(request.method.toUpperCase())) {
				const token = await csrfToken();
				if (token) request.headers.set('X-CSRFToken', token);
			}
			return request;
		},
		onResponse({ response }) {
			if (response.status === 401) options.onUnauthorized?.();
			return response;
		}
	};
}

export function createApi(options: ApiOptions = {}) {
	const client = createClient<paths>({
		baseUrl: options.baseUrl ?? '',
		credentials: 'same-origin',
		...(options.fetch ? { fetch: options.fetch } : {})
	});
	client.use(createMiddleware(options));
	return client;
}

export type Api = ReturnType<typeof createApi>;

/** The text to show for a failed call: the API's own message when it sent one. */
export function errorText(error: unknown, fallback: string): string {
	if (error && typeof error === 'object' && 'detail' in error) {
		const detail = (error as { detail: unknown }).detail;
		if (typeof detail === 'string' && detail) return detail;
	}
	return fallback;
}
