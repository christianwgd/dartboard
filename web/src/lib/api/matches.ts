/**
 * The match API (contract v1), written by hand until the generated schema covers it.
 * All knowledge of the match endpoints lives here so the switch is a one-file change.
 */
import { api as defaultApi } from './default.ts';
import type { Api } from './client.ts';
import { errorText } from './client.ts';

export type OutRule = 'straight' | 'double' | 'master';
export type InRule = 'straight' | 'double';

export interface MatchConfig {
	start: number;
	inRule: InRule;
	outRule: OutRule;
	legsToWin: number;
	setsToWin: number | null;
}

export interface MatchPlayer {
	seat: number;
	playerId: number;
	displayName: string;
	avatarUrl: string | null;
	legsWon: number;
	setsWon: number;
}

export type MatchStatus = 'live' | 'done' | 'aborted';

export interface MatchSummary {
	id: string | number;
	mode: 'x01';
	config: MatchConfig;
	status: MatchStatus;
	league: { id: number; name: string } | null;
	createdAt: string;
	finishedAt: string | null;
	winnerPlayerId: number | null;
	players: MatchPlayer[];
}

/** The full match also carries its legs; the setup and home screens do not read them. */
export interface MatchDetail extends MatchSummary {
	legs: unknown[];
}

export interface CreateMatchBody {
	mode: 'x01';
	config: MatchConfig;
	playerIds: number[];
	leagueId: number | null;
}

export interface ListMatchesQuery {
	status?: MatchStatus;
	playerId?: number;
	leagueId?: number;
	limit?: number;
	before?: string;
}

export type MatchResult<T> =
	{ ok: true; data: T } | { ok: false; message: string; status: number | null };

/** The slice of the client these functions need; the app's client satisfies it. */
export interface LooseClient {
	GET(
		path: string,
		init?: { params?: { path?: Record<string, unknown>; query?: Record<string, unknown> } }
	): Promise<{ data?: unknown; error?: unknown; response: Response }>;
	POST(
		path: string,
		init?: { body?: unknown }
	): Promise<{ data?: unknown; error?: unknown; response: Response }>;
}

const NETWORK = 'The server cannot be reached. Check the connection and try again.';

/** Turns a failed response into the message to show. */
export function failureMessage(status: number, error: unknown, fallback: string): string {
	if (status === 404) return 'Matches are not available on this server yet.';
	if (status === 403) return 'You are not allowed to do that.';
	if (status >= 500) return 'The server had a problem. Try again in a moment.';
	return errorText(error, fallback);
}

async function call<T>(
	run: () => Promise<{ data?: unknown; error?: unknown; response: Response }>,
	fallback: string
): Promise<MatchResult<T>> {
	try {
		const { data, error, response } = await run();
		if (response.ok && data !== undefined) return { ok: true, data: data as T };
		return {
			ok: false,
			message: failureMessage(response.status, error, fallback),
			status: response.status
		};
	} catch {
		return { ok: false, message: NETWORK, status: null };
	}
}

const defaultClient = defaultApi as unknown as LooseClient;

export function createMatch(
	body: CreateMatchBody,
	client: LooseClient = defaultClient
): Promise<MatchResult<MatchDetail>> {
	return call(() => client.POST('/api/v1/matches', { body }), 'Could not start the match.');
}

export function listMatches(
	query: ListMatchesQuery = {},
	client: LooseClient = defaultClient
): Promise<MatchResult<MatchSummary[]>> {
	const clean: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined) clean[key] = value;
	}
	return call(
		() => client.GET('/api/v1/matches', { params: { query: clean } }),
		'Could not load matches.'
	);
}

export function getMatch(
	id: string | number,
	client: LooseClient = defaultClient
): Promise<MatchResult<MatchDetail>> {
	return call(
		() => client.GET('/api/v1/matches/{id}', { params: { path: { id } } }),
		'Could not load the match.'
	);
}

export type { Api };
