/** Sharing a match with a watch link, and following one through it. */
import type { Award } from '#lib/achievements.ts';
import { api as defaultApi } from './default.ts';
import type { Api } from './client.ts';
import type { Dart, MatchDetail } from './matches.ts';

/** `undefined`: this user may not share the match, or the server could not be asked. */
export async function getLink(
	matchId: number,
	api: Api = defaultApi
): Promise<string | null | undefined> {
	try {
		const { data } = await api.GET('/api/v1/matches/{match_id}/watch-link', {
			params: { path: { match_id: matchId } }
		});
		return data ? (data.token ?? null) : undefined;
	} catch {
		return undefined;
	}
}

/** The token of the match's link, or null when it could not be made. */
export async function createLink(matchId: number, api: Api = defaultApi): Promise<string | null> {
	try {
		const { data } = await api.POST('/api/v1/matches/{match_id}/watch-link', {
			params: { path: { match_id: matchId } }
		});
		return data?.token ?? null;
	} catch {
		return null;
	}
}

export async function deleteLink(matchId: number, api: Api = defaultApi): Promise<boolean> {
	try {
		const { response } = await api.DELETE('/api/v1/matches/{match_id}/watch-link', {
			params: { path: { match_id: matchId } }
		});
		return response.ok;
	} catch {
		return false;
	}
}

/** Shows watchers the darts of the turn in progress. Best effort: the turn itself is sent separately. */
export async function sendDarts(
	matchId: number,
	turnNumber: number,
	darts: readonly Dart[],
	api: Api = defaultApi
): Promise<void> {
	try {
		await api.PUT('/api/v1/matches/{match_id}/watch-link/darts', {
			params: { path: { match_id: matchId } },
			body: { turnNumber, darts: [...darts] }
		});
	} catch {
		// Watchers see the turn once it is recorded.
	}
}

export type WatchReply =
	| { status: 'new'; version: string; match: MatchDetail; darts: Dart[]; awards: Award[] }
	| { status: 'same' }
	| { status: 'gone' }
	| { status: 'offline' };

export async function watch(
	token: string,
	since: string,
	api: Api = defaultApi
): Promise<WatchReply> {
	try {
		const { data, response } = await api.GET('/api/v1/watch/{token}', {
			params: { path: { token }, query: { since } }
		});
		if (response.status === 204) return { status: 'same' };
		if (response.status === 404) return { status: 'gone' };
		if (!data) return { status: 'offline' };
		return {
			status: 'new',
			version: data.version,
			match: data.match as MatchDetail,
			darts: data.darts,
			awards: data.awards
		};
	} catch {
		return { status: 'offline' };
	}
}
