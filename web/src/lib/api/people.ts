/** Calls for managing players, leagues and the signed-in account. Errors come back as plain messages. */
import { api as defaultApi } from './default.ts';
import type { FavouriteDouble } from '#lib/engine/checkout.ts';
import type { Api } from './client.ts';
import { errorText } from './client.ts';
import type { components } from './schema.d.ts';

export type PlayerDetail = components['schemas']['PlayerDetailOut'];
export type PlayerBasic = components['schemas']['PlayerOut'];
export type LeagueData = components['schemas']['LeagueOut'];

export type Result<T> =
	{ ok: true; data: T } | { ok: false; message: string; status: number | null };

const NETWORK = 'The server cannot be reached. Check the connection and try again.';

type Reply = { data?: unknown; error?: unknown; response: Response };

/** What to show for a failed call: the server's own message when there is one. */
export function failure(status: number, error: unknown, fallback: string): string {
	if (status >= 500) return 'The server had a problem. Try again in a moment.';
	if (status === 401) return 'You were signed out. Sign in again.';
	return errorText(error, fallback);
}

async function call<T>(run: () => Promise<Reply>, fallback: string): Promise<Result<T>> {
	try {
		const { data, error, response } = await run();
		if (response.ok) return { ok: true, data: data as T };
		return {
			ok: false,
			message: failure(response.status, error, fallback),
			status: response.status
		};
	} catch {
		return { ok: false, message: NETWORK, status: null };
	}
}

const client = defaultApi as Api;

export interface PlayerCreate {
	firstName: string;
	lastName?: string;
	nickname?: string;
	username?: string;
	password?: string;
}

export const createPlayer = (body: PlayerCreate, api: Api = client) =>
	call<PlayerDetail>(() => api.POST('/api/v1/players', { body }), 'Could not add the player.');

export const getProfile = (id: number, api: Api = client) =>
	call<PlayerDetail>(
		() => api.GET('/api/v1/players/{player_id}/profile', { params: { path: { player_id: id } } }),
		'Could not load the player.'
	);

export const listPlayers = (includeInactive: boolean, api: Api = client) =>
	call<PlayerBasic[]>(
		() => api.GET('/api/v1/players', { params: { query: { includeInactive } } }),
		'Could not load the players.'
	);

export interface PlayerChanges {
	firstName?: string;
	lastName?: string;
	nickname?: string | null;
	favouriteDouble?: FavouriteDouble;
}

export const updatePlayer = (id: number, body: PlayerChanges, api: Api = client) =>
	call<PlayerDetail>(
		() => api.PATCH('/api/v1/players/{player_id}', { params: { path: { player_id: id } }, body }),
		'Could not save the changes.'
	);

export const setLogin = (id: number, username: string, password: string, api: Api = client) =>
	call<PlayerDetail>(
		() =>
			api.POST('/api/v1/players/{player_id}/login', {
				params: { path: { player_id: id } },
				body: { username, password }
			}),
		'Could not set up the sign-in.'
	);

export const setPassword = (id: number, password: string, api: Api = client) =>
	call<PlayerDetail>(
		() =>
			api.PUT('/api/v1/players/{player_id}/password', {
				params: { path: { player_id: id } },
				body: { password }
			}),
		'Could not set the password.'
	);

export const setActive = (id: number, isActive: boolean, api: Api = client) =>
	call<PlayerDetail>(
		() =>
			api.PUT('/api/v1/players/{player_id}/active', {
				params: { path: { player_id: id } },
				body: { isActive }
			}),
		'Could not change the player.'
	);

export const deletePlayer = (id: number, api: Api = client) =>
	call<undefined>(
		() => api.DELETE('/api/v1/players/{player_id}', { params: { path: { player_id: id } } }),
		'Could not delete the player.'
	);

export const uploadAvatar = (id: number, file: File, api: Api = client) =>
	call<PlayerDetail>(
		() =>
			api.POST('/api/v1/players/{player_id}/avatar', {
				params: { path: { player_id: id } },
				body: { file: file as unknown as string },
				bodySerializer: () => {
					const form = new FormData();
					form.append('file', file);
					return form;
				}
			}),
		'Could not upload the picture.'
	);

export const removeAvatar = (id: number, api: Api = client) =>
	call<PlayerDetail>(
		() => api.DELETE('/api/v1/players/{player_id}/avatar', { params: { path: { player_id: id } } }),
		'Could not remove the picture.'
	);

export const changePassword = (current: string, next: string, api: Api = client) =>
	call<components['schemas']['MeOut']>(
		() =>
			api.POST('/api/v1/me/password', {
				body: { currentPassword: current, newPassword: next }
			}),
		'Could not change the password.'
	);

export interface LeagueBody {
	name?: string;
	playerIds?: number[];
	managerIds?: number[];
}

export const createLeague = (body: LeagueBody, api: Api = client) =>
	call<LeagueData>(() => api.POST('/api/v1/leagues', { body }), 'Could not create the league.');

export const updateLeague = (id: number, body: LeagueBody, api: Api = client) =>
	call<LeagueData>(
		() => api.PATCH('/api/v1/leagues/{league_id}', { params: { path: { league_id: id } }, body }),
		'Could not save the league.'
	);

export const deleteLeague = (id: number, api: Api = client) =>
	call<undefined>(
		() => api.DELETE('/api/v1/leagues/{league_id}', { params: { path: { league_id: id } } }),
		'Could not delete the league.'
	);
