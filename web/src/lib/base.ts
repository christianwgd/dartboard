import { resolve } from '$app/paths';

// The typed route table does not know paths built at runtime, so call resolve() untyped.
const resolvePath = resolve as unknown as (path: string) => string;

/** The app's base path (`/app`), without a trailing slash. */
export const base = resolvePath('/').replace(/\/$/, '');

/** A link or navigation target for a path inside the app. */
export function href(path: string): string {
	return `${base}${path}`;
}
