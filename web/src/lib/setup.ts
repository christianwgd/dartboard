/** Match setup state: who throws in which order, the rules, and what is remembered. */
import type { GameMode, InRule, MatchConfig, OutRule } from '#lib/api/matches.ts';
import type { Advance } from '#lib/engine/atc.ts';
import type { Scoring } from '#lib/engine/cricket.ts';

export const MAX_PLAYERS = 8;
export const STARTS = [301, 501, 701] as const;
export const MAX_LEGS = 11;
export const MAX_SETS = 7;

export interface SetupState {
	/** Player ids in throw order. */
	order: number[];
	game: GameMode;
	/** Cricket only. */
	scoring: Scoring;
	/** Around the Clock only. */
	advance: Advance;
	bull: boolean;
	start: number;
	legsToWin: number;
	playSets: boolean;
	setsToWin: number;
	outRule: OutRule;
	inRule: InRule;
	/** null: quick play. */
	leagueId: number | null;
}

export interface LeagueLike {
	id: number;
	name: string;
	playerIds: number[];
}

export interface PlayerLike {
	id: number;
	displayName: string;
	computerAverage?: number | null;
}

export function defaultSetup(): SetupState {
	return {
		order: [],
		game: 'x01',
		scoring: 'standard',
		advance: 'one',
		bull: true,
		start: 501,
		legsToWin: 2,
		playSets: false,
		setsToWin: 2,
		outRule: 'double',
		inRule: 'straight',
		leagueId: null
	};
}

export function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, Math.round(value)));
}

/** Adds the player at the end, or removes them. Never more than eight. */
export function toggle(order: readonly number[], id: number): number[] {
	if (order.includes(id)) return order.filter((x) => x !== id);
	if (order.length >= MAX_PLAYERS) return [...order];
	return [...order, id];
}

/** Moves the entry at index `from` to index `to`; out-of-range indexes are clamped. */
export function move<T>(order: readonly T[], from: number, to: number): T[] {
	const next = [...order];
	if (!Number.isInteger(from) || from < 0 || from >= next.length) return next;
	const target = Math.min(next.length - 1, Math.max(0, Math.round(to)));
	const [item] = next.splice(from, 1);
	next.splice(target, 0, item);
	return next;
}

/** The row index a dragged row lands on after moving `dy` pixels, given the row height. */
export function dropIndex(from: number, dy: number, rowHeight: number, count: number): number {
	if (rowHeight <= 0 || count < 1) return from;
	return Math.min(count - 1, Math.max(0, from + Math.round(dy / rowHeight)));
}

/** Where row `i` sits while row `from` is held over `to`: the rows in between shift by one. */
export function slot(i: number, from: number, to: number): number {
	if (i === from) return to;
	if (from < to && i > from && i <= to) return i - 1;
	if (from > to && i >= to && i < from) return i + 1;
	return i;
}

/** Fisher-Yates with an injectable random source so tests are repeatable. */
export function shuffle(order: readonly number[], random: () => number = Math.random): number[] {
	const next = [...order];
	for (let i = next.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[next[i], next[j]] = [next[j], next[i]];
	}
	return next;
}

/** The first player must be the signed-in player when nothing else was chosen. */
export function initialOrder(
	remembered: readonly number[],
	available: readonly number[],
	meId: number | null | undefined
): number[] {
	const known = new Set(available);
	const kept = remembered.filter((id, i) => known.has(id) && remembered.indexOf(id) === i);
	const order = kept.slice(0, MAX_PLAYERS);
	if (order.length > 0) return order;
	return meId != null && known.has(meId) ? [meId] : [];
}

/** Players picked who are not in the league. Empty when quick play or all are members. */
export function nonMembers(
	order: readonly number[],
	league: LeagueLike | null | undefined
): number[] {
	if (!league) return [];
	return order.filter((id) => !league.playerIds.includes(id));
}

/** The plain-language problem with the current choice, or null when it can start. */
export function problem(
	state: SetupState,
	league: LeagueLike | null | undefined,
	players: readonly PlayerLike[]
): string | null {
	if (state.order.length < 1) return 'Pick at least one player.';
	const computers = new Set(players.filter((p) => p.computerAverage).map((p) => p.id));
	if (state.order.every((id) => computers.has(id))) return 'Pick at least one person as well.';
	const missing = nonMembers(state.order, league);
	if (league && missing.length > 0) {
		const names = missing.map((id) => players.find((p) => p.id === id)?.displayName ?? 'A player');
		const list =
			names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
		const verb = names.length === 1 ? 'is' : 'are';
		return `${list} ${verb} not in ${league.name}. Only members can play a league match. Remove them or choose quick play.`;
	}
	return null;
}

export function toConfig(state: SetupState): MatchConfig {
	const length = {
		legsToWin: clamp(state.legsToWin, 1, MAX_LEGS),
		setsToWin: state.playSets ? clamp(state.setsToWin, 1, MAX_SETS) : null
	};
	if (state.game === 'cricket') return { scoring: state.scoring, ...length };
	if (state.game === 'atc') return { advance: state.advance, bull: state.bull, ...length };
	return { start: state.start, inRule: state.inRule, outRule: state.outRule, ...length };
}

export function toBody(state: SetupState) {
	return {
		mode: state.game,
		config: toConfig(state),
		playerIds: [...state.order],
		leagueId: state.leagueId
	};
}

const KEY = 'dartboard.setup.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function save(state: SetupState, store: Store | undefined = safeStorage()): void {
	try {
		store?.setItem(KEY, JSON.stringify(state));
	} catch {
		// Private mode or full storage: remembering is a convenience only.
	}
}

function int(value: unknown, fallback: number, min: number, max: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

/** Reads the remembered setup, ignoring anything that does not look right. */
export function restore(store: Store | undefined = safeStorage()): SetupState {
	const base = defaultSetup();
	let raw: unknown;
	try {
		const text = store?.getItem(KEY);
		raw = text ? JSON.parse(text) : null;
	} catch {
		return base;
	}
	if (!raw || typeof raw !== 'object') return base;
	const r = raw as Record<string, unknown>;
	const order = Array.isArray(r.order)
		? r.order.filter((x): x is number => Number.isInteger(x)).slice(0, MAX_PLAYERS)
		: [];
	return {
		order: order.filter((id, i) => order.indexOf(id) === i),
		game: r.game === 'cricket' || r.game === 'atc' ? r.game : 'x01',
		scoring: ['standard', 'cutthroat', 'none'].includes(r.scoring as string)
			? (r.scoring as Scoring)
			: base.scoring,
		advance: ['one', 'multiplier', 'doubles'].includes(r.advance as string)
			? (r.advance as Advance)
			: base.advance,
		bull: r.bull !== false,
		start: STARTS.includes(r.start as 301) ? (r.start as number) : base.start,
		legsToWin: int(r.legsToWin, base.legsToWin, 1, MAX_LEGS),
		playSets: r.playSets === true,
		setsToWin: int(r.setsToWin, base.setsToWin, 1, MAX_SETS),
		outRule: ['straight', 'double', 'master'].includes(r.outRule as string)
			? (r.outRule as OutRule)
			: base.outRule,
		inRule: ['straight', 'double'].includes(r.inRule as string)
			? (r.inRule as InRule)
			: base.inRule,
		leagueId: Number.isInteger(r.leagueId) ? (r.leagueId as number) : null
	};
}

function safeStorage(): Store | undefined {
	try {
		return typeof localStorage === 'undefined' ? undefined : localStorage;
	} catch {
		return undefined;
	}
}
