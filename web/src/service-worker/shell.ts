// What the service worker decides, without the worker around it.

/** How long the server may take to send the page before the copy on the device is shown. */
export const PAGE_WAIT_MS = 2500;
/** A proxy answers with these while the server behind it is down or restarting. */
const DOWN = new Set([502, 503, 504]);

const PREFIX = 'dartboard-app-';

export function cacheName(version: string): string {
	return PREFIX + version;
}

export type Plan = 'page' | 'file' | 'network';

/** How to answer a request. Everything outside the app (the API, the admin) always goes to the server. */
export function planFor(
	request: { method: string; mode: string; url: string; ranged: boolean },
	app: { origin: string; base: string; files: ReadonlySet<string> }
): Plan {
	const url = new URL(request.url);
	const inside = url.pathname === app.base || url.pathname.startsWith(`${app.base}/`);
	if (request.method !== 'GET' || url.origin !== app.origin || !inside) return 'network';
	if (request.mode === 'navigate') return 'page';
	// Part of a file: a stored copy cannot answer that.
	if (request.ranged) return 'network';
	// Files of an older version may still be stored for a page that was open during an update.
	if (app.files.has(url.pathname) || url.pathname.startsWith(`${app.base}/_app/immutable/`)) {
		return 'file';
	}
	return 'network';
}

/** The page from the server, so that updates show at once; the stored one when that fails or is slow. */
export async function openPage(
	load: () => Promise<Response>,
	stored: () => Promise<Response | undefined>,
	waitMs = PAGE_WAIT_MS
): Promise<Response> {
	const loading = load().catch(() => null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), waitMs)));
	const first = await Promise.race([loading, late]);
	clearTimeout(timer);
	if (first && !DOWN.has(first.status)) return first;
	return (await stored()) ?? first ?? (await loading) ?? Response.error();
}

/** Stored versions to delete: all but the current one and the one before, which may still be open. */
export function outdated(names: readonly string[], current: string): string[] {
	const others = names.filter((name) => name.startsWith(PREFIX) && name !== current);
	return others.slice(0, -1);
}
