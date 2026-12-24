import { api as defaultApi, onSessionExpired } from '#lib/api/default.ts';
import type { Api } from '#lib/api/client.ts';
import { errorText } from '#lib/api/client.ts';
import type { components } from '#lib/api/schema.d.ts';
import { forgetMatches } from '#lib/scoring/saved.ts';
import { forgetTrainee } from '#lib/training/saved.ts';
import { within } from '#lib/within.ts';

export type Me = components['schemas']['MeOut'];
export type Player = components['schemas']['PlayerOut'];
export type League = components['schemas']['LeagueOut'];

/** unknown: not asked yet. offline: the server could not be reached. */
export type SessionStatus = 'unknown' | 'in' | 'out' | 'offline';

/** Longer than this without an answer counts as no connection; a late answer still counts. */
const WAIT_MS = 3000;

export function displayNameFor(user: Me): string {
	return user.player?.displayName || user.firstName || user.username;
}

export function createSession(api: Api) {
	let user = $state<Me | null>(null);
	let status = $state<SessionStatus>('unknown');
	let leagues = $state<League[] | null>(null);

	return {
		get user() {
			return user;
		},
		get status() {
			return status;
		},
		/** null until loaded. Leagues are optional, so an empty list is normal. */
		get leagues() {
			return leagues;
		},
		get displayName() {
			return user ? displayNameFor(user) : '';
		},

		/** Asks the server who is signed in. */
		async load(): Promise<void> {
			const asking = (async () => {
				try {
					const { data, response } = await api.GET('/api/v1/me');
					if (response.status >= 500) return 'offline';
					user = data ?? null;
					return data ? 'in' : 'out';
				} catch {
					return 'offline';
				}
			})().then((answer) => (status = answer));
			if ((await within(asking, WAIT_MS)) === null) status = 'offline';
		},

		/** Loads the leagues; the Leagues tab only shows when there is at least one. */
		async loadLeagues(): Promise<boolean> {
			try {
				const { data } = await api.GET('/api/v1/leagues');
				if (data) leagues = data;
				return Boolean(data);
			} catch {
				return false;
			}
		},

		/** Resolves to null on success, otherwise the message to show. */
		async login(username: string, password: string): Promise<string | null> {
			try {
				const { data, error } = await api.POST('/api/v1/auth/login', {
					body: { username, password }
				});
				if (!data) return errorText(error, 'Could not sign in. Try again.');
				user = data;
				status = 'in';
				return null;
			} catch {
				return 'The server cannot be reached. Check the connection and try again.';
			}
		},

		/**
		 * The server said 401 while the app thought it was signed in (the session ran out). Forgetting the
		 * user lets the shell send them to the login page, which brings them back to where they were.
		 */
		expire(): void {
			if (status !== 'in') return;
			user = null;
			leagues = null;
			status = 'out';
		},

		async logout(): Promise<void> {
			forgetMatches();
			forgetTrainee();
			try {
				await api.POST('/api/v1/auth/logout');
			} catch {
				// Signing out locally is still right if the request did not get through.
			}
			user = null;
			leagues = null;
			status = 'out';
		},

		/** Empty text clears the nickname. Resolves to null on success, otherwise the message. */
		async setNickname(nickname: string): Promise<string | null> {
			try {
				const { data, error } = await api.PATCH('/api/v1/me/player', {
					body: { nickname: nickname.trim() || null }
				});
				if (!data) return errorText(error, 'Could not save the nickname. Try again.');
				if (user) user = { ...user, player: data };
				return null;
			} catch {
				return 'The server cannot be reached. Check the connection and try again.';
			}
		}
	};
}

export type Session = ReturnType<typeof createSession>;

/** The one session the whole app shares. */
export const session = createSession(defaultApi);
onSessionExpired(() => session.expire());
