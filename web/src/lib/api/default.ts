import { goto } from '$app/navigation';
import { base, href } from '#lib/base.ts';
import { DEMO } from '#lib/demo/flag.ts';
import { isPublic, loginPath, withoutBase } from '#lib/nav.ts';
import { createApi } from './client.ts';

const expiredHandlers: (() => void)[] = [];

/** Runs when any request answers 401, before the user is sent to the login page. */
export function onSessionExpired(handler: () => void): void {
	expiredHandlers.push(handler);
}

function sendToLogin() {
	for (const handler of expiredHandlers) handler();
	const here = withoutBase(location.pathname + location.search, base);
	if (isPublic(here)) return;
	void goto(href(loginPath(here)), { replaceState: true });
}

/** The demo has no server; it answers its own requests. */
const inBrowser = async (request: Request) =>
	(await import('#lib/demo/backend.ts')).answer(request, href('/demo.json'));

/** The client the app uses: same-origin, CSRF header, and 401 goes to the login page. */
export const api = createApi({
	onUnauthorized: sendToLogin,
	...(DEMO ? { fetch: inBrowser } : {})
});
