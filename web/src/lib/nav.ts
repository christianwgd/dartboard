/** Paths inside the app, without the `/app` base. */

export const DEFAULT_NEXT = '/';

/** Accepts only a local path; anything else (other sites, protocol tricks) becomes the home page. */
export function safeNext(raw: string | null | undefined): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
		return DEFAULT_NEXT;
	}
	if (/^\/login(\/|\?|#|$)/.test(raw)) return DEFAULT_NEXT;
	return raw;
}

/** The login path (without base) that returns to `current` afterwards. */
export function loginPath(current: string): string {
	const next = safeNext(current);
	return next === DEFAULT_NEXT ? '/login' : `/login?next=${encodeURIComponent(next)}`;
}

/** Strips the base from a full location path, e.g. `/app/players?x=1` -> `/players?x=1`. */
export function withoutBase(pathAndQuery: string, base: string): string {
	if (
		base &&
		(pathAndQuery === base ||
			pathAndQuery.startsWith(`${base}/`) ||
			pathAndQuery.startsWith(`${base}?`))
	) {
		const rest = pathAndQuery.slice(base.length);
		return rest.startsWith('/') ? rest : `/${rest}`;
	}
	return pathAndQuery;
}

/** Initials for an avatar: first letters of the first two words. */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return '?';
	const letters =
		words.length === 1
			? Array.from(words[0]).slice(0, 2)
			: [words[0], words[1]].map((w) => Array.from(w)[0]);
	return letters.join('').toLocaleUpperCase();
}

/** Pages that work without an account, so an answer of 401 must not lead away from them. */
export function isPublic(path: string): boolean {
	return /^\/(?:login(?:$|\?)|watch\/)/.test(path);
}
