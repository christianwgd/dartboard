/**
 * The match API (contract v1), written by hand until the generated schema covers it.
 * All knowledge of the match endpoints lives here so the switch is a one-file change.
 */
import type { FavouriteDouble } from '#lib/engine/checkout.ts';
import { DEMO } from '#lib/demo/flag.ts';
import { api as defaultApi } from './default.ts';
import type { Api } from './client.ts';
import { errorText } from './client.ts';
import type { AtcConfig } from '#lib/engine/atc.ts';
import type { CricketConfig } from '#lib/engine/cricket.ts';

export type OutRule = 'straight' | 'double' | 'master';
export type InRule = 'straight' | 'double';

/** The rules of an X01 match. */
export interface X01Rules {
	start: number;
	inRule: InRule;
	outRule: OutRule;
	legsToWin: number;
	setsToWin: number | null;
}

export type GameMode = 'x01' | 'cricket' | 'atc';

/** Which one it is follows from the match's `mode`; `isX01`, `isCricket` and `isAtc` tell them apart. */
export type MatchConfig = X01Rules | CricketConfig | AtcConfig;

export interface MatchPlayer {
	favouriteDouble?: FavouriteDouble;
	/** Only computer opponents have one: the average they play at. */
	computerAverage?: number | null;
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
	mode: GameMode;
	config: MatchConfig;
	status: MatchStatus;
	league: { id: number; name: string } | null;
	createdAt: string;
	finishedAt: string | null;
	winnerPlayerId: number | null;
	/** The user who started the match, or null for imported ones. */
	createdById?: number | null;
	players: MatchPlayer[];
}

export interface Dart {
	segment: number;
	multiplier: number;
}

export interface TurnOut {
	id: string;
	seat: number;
	/** 1-based within the leg. */
	ord: number;
	total: number;
	remainingAfter: number;
	isBust: boolean;
	isCheckout: boolean;
	/** Cricket: marks that counted. Around the Clock: darts that hit. */
	marks?: number | null;
	dartsUsed: number;
	/** Empty when the turn was entered as a total. */
	darts: Dart[];
}

export interface LegOut {
	id: number;
	/** 0-based across the whole match. */
	index: number;
	setNo: number | null;
	ord: number;
	starterSeat: number;
	winnerSeat: number | null;
	turns: TurnOut[];
}

/** The full match also carries its legs. */
export interface MatchDetail extends MatchSummary {
	legs: LegOut[];
}

export type MatchOut = MatchDetail;

export interface TurnBody {
	id: string;
	legIndex: number;
	seat: number;
	darts?: Dart[];
	total?: number;
	clientTs?: string;
}

/** How a turn upload ended. A thrown error (no network) is handled by the caller as "offline". */
export type TurnReply =
	| { status: 'ok'; match: MatchDetail }
	| { status: 'conflict'; match: MatchDetail }
	| { status: 'rejected'; detail: string }
	| { status: 'unavailable' };

export interface CreateMatchBody {
	mode: GameMode;
	config: MatchConfig;
	playerIds: number[];
	leagueId: number | null;
	/** The finished match this repeats; its watch link moves along. */
	rematchOf?: number;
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
		init?: { body?: unknown; params?: { path?: Record<string, unknown> } }
	): Promise<{ data?: unknown; error?: unknown; response: Response }>;
	DELETE(
		path: string,
		init?: { params?: { path?: Record<string, unknown> } }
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

/**
 * Sends one turn. Retrying with the same `id` is safe: the server answers with the stored match.
 * A thrown error means the network is down.
 */
export async function postTurn(
	matchId: string | number,
	body: TurnBody,
	client: LooseClient = defaultClient
): Promise<TurnReply> {
	const { data, error, response } = await client.POST('/api/v1/matches/{id}/turns', {
		body,
		params: { path: { id: matchId } }
	});
	const { status } = response;
	if (response.ok && data) return { status: 'ok', match: data as MatchDetail };
	if (status === 409) {
		const match = (error as { match?: MatchDetail } | undefined)?.match;
		if (match) return { status: 'conflict', match };
	}
	if (status >= 400 && status < 500 && ![401, 408, 429].includes(status)) {
		return { status: 'rejected', detail: errorText(error, 'The turn was not accepted.') };
	}
	return { status: 'unavailable' };
}

/** Removes the last turn of the match on the server. */
export function undoLastTurn(
	matchId: string | number,
	client: LooseClient = defaultClient
): Promise<MatchResult<MatchDetail>> {
	return call(
		() => client.DELETE('/api/v1/matches/{id}/turns/last', { params: { path: { id: matchId } } }),
		'Could not undo the turn.'
	);
}

export function abortMatch(
	matchId: string | number,
	client: LooseClient = defaultClient
): Promise<MatchResult<MatchDetail>> {
	return call(
		() => client.POST('/api/v1/matches/{id}/abort', { params: { path: { id: matchId } } }),
		'Could not end the match.'
	);
}

/** Deletes a match with all its turns. Only its starter and staff may. Null on success, else the problem. */
export async function deleteMatch(
	matchId: string | number,
	client: LooseClient = defaultClient
): Promise<string | null> {
	try {
		const { error, response } = await client.DELETE('/api/v1/matches/{match_id}', {
			params: { path: { match_id: matchId } }
		});
		return response.ok ? null : errorText(error, 'Could not delete the match.');
	} catch {
		return 'No connection. Try again when you are online.';
	}
}

/** Whether the signed-in user may delete the match; the server checks again. */
export function canDeleteMatch(
	match: Pick<MatchSummary, 'createdById'>,
	user: { id: number; isStaff: boolean } | null
): boolean {
	return user !== null && (user.isStaff || match.createdById === user.id);
}

/** The server lets the players of a match, whoever started it and staff watch it. */
export function canWatchMatch(
	match: Pick<MatchSummary, 'status' | 'createdById' | 'players'>,
	user: { id: number; isStaff: boolean; player?: { id: number } | null } | null
): boolean {
	if (DEMO || user === null || match.status !== 'live') return false;
	const playing = match.players.some((p) => p.playerId === user.player?.id);
	return playing || user.isStaff || match.createdById === user.id;
}

export type { Api };
