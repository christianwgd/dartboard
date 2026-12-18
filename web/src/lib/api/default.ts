import { goto } from '$app/navigation';
import { base, href } from '#lib/base.ts';
import { loginPath, withoutBase } from '#lib/nav.ts';
import { createApi } from './client.ts';

function sendToLogin() {
	const here = withoutBase(location.pathname + location.search, base);
	if (here === '/login' || here.startsWith('/login?')) return;
	void goto(href(loginPath(here)), { replaceState: true });
}

/** The client the app uses: same-origin, CSRF header, and 401 goes to the login page. */
export const api = createApi({ onUnauthorized: sendToLogin });
