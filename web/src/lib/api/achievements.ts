import type { Achievement, Award } from '#lib/achievements.ts';
import { api as defaultApi } from './default.ts';
import type { Api } from './client.ts';

/** Every call answers null when the server cannot be asked; the screens then do without. */

export async function matchAwards(id: number, api: Api = defaultApi): Promise<Award[] | null> {
	try {
		const { data } = await api.GET('/api/v1/matches/{match_id}/achievements', {
			params: { path: { match_id: id } }
		});
		return data ?? null;
	} catch {
		return null;
	}
}

export async function latestAwards(limit: number, api: Api = defaultApi): Promise<Award[] | null> {
	try {
		const { data } = await api.GET('/api/v1/achievements/latest', { params: { query: { limit } } });
		return data ?? null;
	} catch {
		return null;
	}
}

export async function playerAchievements(
	id: number,
	api: Api = defaultApi
): Promise<Achievement[] | null> {
	try {
		const { data } = await api.GET('/api/v1/achievements/players/{player_id}', {
			params: { path: { player_id: id } }
		});
		return data ?? null;
	} catch {
		return null;
	}
}
