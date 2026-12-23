// Replayable match model. State is never stored: it is derived by replaying the ordered list of
// committed turns (plus the darts of the turn in progress). Everything here is immutable.
import { applyAtcTurn, atcStart, isAtc, type AtcConfig } from './atc.ts';
import { applyCricketTurn, isCricket, type CricketConfig, type LegState } from './cricket.ts';
import { replayCricket } from './cricketmatch.ts';
import {
	applyTurn,
	legStarter,
	matchState,
	MAX_DARTS,
	type Dart,
	type TurnResult,
	type X01Config
} from './x01.ts';

export type GameConfig = X01Config | CricketConfig | AtcConfig;

export function isX01(config: GameConfig): config is X01Config {
	return 'start' in config;
}

/** The games in which every player counts down on their own: X01 and Around the Clock. */
export type CountdownConfig = X01Config | AtcConfig;

export function startOf(config: CountdownConfig): number {
	return isAtc(config) ? atcStart(config) : config.start;
}

/** One turn from `left`: the result, the darts thrown, and what counts for the average. */
export function countdownTurn(config: CountdownConfig, left: number, turn: Turn) {
	if (isAtc(config)) {
		if (!turn.darts) throw new Error('Around the Clock needs the darts, not a total');
		const { left: after, hits } = applyAtcTurn(left, config, turn.darts);
		const result: TurnResult = { remainingAfter: after, isBust: false, isCheckout: after === 0 };
		return { result, darts: turn.darts.length, counted: hits };
	}
	const result = applyTurn(left, config, turn);
	const darts = turn.darts ? turn.darts.length : MAX_DARTS;
	return { result, darts, counted: left - result.remainingAfter };
}

/** Points for three darts in X01, darts that hit out of a hundred in Around the Clock. */
export function averageOf(config: CountdownConfig, counted: number, darts: number): number {
	return darts > 0 ? (counted * (isAtc(config) ? 100 : 3)) / darts : 0;
}

/** A committed turn: either the darts thrown (1-3) or a quick-entry total. The seat is implied by order. */
export type Turn =
	{ darts: readonly Dart[]; total?: undefined } | { total: number; darts?: undefined };

export interface Pending {
	darts: readonly Dart[];
}

export const EMPTY_PENDING: Pending = { darts: [] };

/**
 * In Cricket `remaining` and `liveRemaining` are the points, and averages are marks per round. In
 * Around the Clock they are the numbers left, and averages are the hit rate in percent.
 */
export interface SeatView {
	/** Score left after committed turns. */
	remaining: number;
	/** Score left including the darts of a turn in progress (the same as `remaining` for other seats). */
	liveRemaining: number;
	/** Cricket: marks on each field, with the darts of the turn in progress. Null in X01. */
	marks: readonly number[] | null;
	/** Legs won in the current set (or in the match when no sets are played). */
	legs: number;
	sets: number;
	/** Darts thrown in the current leg and the points scored with them. */
	darts: number;
	points: number;
	/** 3-dart average of the current leg (0 before the first dart). */
	average: number;
}

export interface MatchView {
	config: GameConfig;
	seats: SeatView[];
	/** 0-based number of the current leg over the whole match. */
	legIndex: number;
	/** Seat that threw first in the current leg. */
	legStarter: number;
	/** Seat whose turn it is (the winner once the match is over). */
	currentSeat: number;
	/** Darts still in hand for the current turn (3 - pending darts). */
	dartsInHand: number;
	pending: readonly Dart[];
	/** Result of the pending darts so far, or null with no pending darts. */
	pendingResult: TurnResult | null;
	/** Seat that won the leg with the last committed turn, otherwise null. */
	lastLegWinner: number | null;
	/** Seat that won the match, or null while it is open. */
	winner: number | null;
	matchFinished: boolean;
	turnCount: number;
	/** Cricket: the leg after the committed turns. */
	leg: LegState | null;
	/** Cricket: marks of the turn in progress. Around the Clock: numbers it moved on. */
	turnMarks: number;
}

export interface AddDartResult {
	pending: Pending;
	/** Why the turn ended: bust, checkout or three darts thrown; null while darts remain. */
	ended: 'bust' | 'checkout' | 'darts' | null;
	result: TurnResult;
}

/**
 * Derive the whole match view from the committed turns and the darts in progress. A quick-entry
 * total counts as three darts for the average, as the real dart count is unknown.
 */
export function replay(
	config: GameConfig,
	seats: number,
	turns: readonly Turn[],
	pending: Pending = EMPTY_PENDING
): MatchView {
	if (isCricket(config)) return replayCricket(config, seats, turns, pending);
	const start = startOf(config);
	const remaining = new Array<number>(seats).fill(start);
	const darts = new Array<number>(seats).fill(0);
	const counted = new Array<number>(seats).fill(0);
	const winners: number[] = [];
	let starter = legStarter(0, seats);
	let seat = starter;
	let lastLegWinner: number | null = null;
	let decided: number | null = null;

	for (const turn of turns) {
		if (decided !== null) throw new Error('turn recorded after the match was decided');
		const { result: r, ...thrown } = countdownTurn(config, remaining[seat], turn);
		darts[seat] += thrown.darts;
		counted[seat] += thrown.counted;
		remaining[seat] = r.remainingAfter;
		lastLegWinner = null;
		if (r.isCheckout) {
			winners.push(seat);
			lastLegWinner = seat;
			if (matchState(config, seats, winners).winner !== null) {
				decided = seat;
				continue;
			}
			remaining.fill(start);
			darts.fill(0);
			counted.fill(0);
			starter = legStarter(winners.length, seats);
			seat = starter;
		} else {
			seat = (seat + 1) % seats;
		}
	}

	const state = matchState(config, seats, winners);
	if (decided !== null) seat = decided;

	let pendingResult: TurnResult | null = null;
	if (pending.darts.length > 0) {
		if (decided !== null) throw new Error('darts entered after the match was decided');
		pendingResult = countdownTurn(config, remaining[seat], pending).result;
	}

	const seatViews: SeatView[] = remaining.map((left, i) => {
		const points = start - left;
		return {
			remaining: left,
			liveRemaining: i === seat && pendingResult ? pendingResult.remainingAfter : left,
			marks: null,
			legs: state.legs[i],
			sets: state.sets[i],
			darts: darts[i],
			points,
			average: averageOf(config, counted[i], darts[i])
		};
	});

	return {
		config,
		seats: seatViews,
		legIndex: winners.length - (decided !== null ? 1 : 0),
		legStarter: starter,
		currentSeat: seat,
		dartsInHand: decided !== null ? 0 : MAX_DARTS - pending.darts.length,
		pending: pending.darts,
		pendingResult,
		lastLegWinner,
		winner: state.winner,
		matchFinished: state.winner !== null,
		turnCount: turns.length,
		leg: null,
		turnMarks: isAtc(config) && pendingResult ? remaining[seat] - pendingResult.remainingAfter : 0
	};
}

/** What a turn of these darts does to the score. Throws for darts that cannot have been thrown. */
export type Judge = (darts: readonly Dart[]) => TurnResult;

/** Judges the turn of the player who is up in `view`, whose own darts in progress do not count. */
export function judgeOf(view: MatchView): Judge {
	const { config, currentSeat: seat, leg } = view;
	if (!isCricket(config)) {
		const { remaining } = view.seats[seat];
		return (darts) => countdownTurn(config, remaining, { darts }).result;
	}
	return (darts) => {
		const { state } = applyCricketTurn(leg!, seat, config, darts);
		return {
			remainingAfter: state.points[seat],
			isBust: false,
			isCheckout: state.winner !== null
		};
	};
}

/**
 * Add one dart to the turn in progress. When the turn ended (bust, checkout or the third dart) the
 * caller commits `pending.darts` as a turn and starts a new empty pending.
 */
export function addDart(view: MatchView, dart: Dart): AddDartResult {
	if (view.matchFinished) throw new Error('match is already finished');
	if (view.pending.length >= MAX_DARTS) throw new Error('a turn has at most 3 darts');
	const darts = [...view.pending, dart];
	const result = judgeOf(view)(darts);
	const ended = result.isCheckout
		? 'checkout'
		: result.isBust
			? 'bust'
			: darts.length === MAX_DARTS
				? 'darts'
				: null;
	return { pending: { darts }, ended, result };
}

/** Commit the pending darts as a turn (immutable append). */
export function commit(turns: readonly Turn[], pending: Pending): Turn[] {
	if (pending.darts.length === 0) throw new Error('no darts to commit');
	return [...turns, { darts: pending.darts }];
}

/**
 * Undo: drop the last dart of the turn in progress, otherwise the last committed turn. Works across
 * turn and leg boundaries because state is replayed from the turns that remain.
 */
export function undo(
	turns: readonly Turn[],
	pending: Pending = EMPTY_PENDING
): { turns: readonly Turn[]; pending: Pending } {
	if (pending.darts.length > 0) {
		return { turns, pending: { darts: pending.darts.slice(0, -1) } };
	}
	return { turns: turns.slice(0, -1), pending };
}
