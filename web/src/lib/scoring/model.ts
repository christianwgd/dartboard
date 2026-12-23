// Turns the server's match into engine turns, merges the local queue on top, and computes the
// match-wide figures the scoreboard shows. No rules live here: everything goes through the engine.
import type { MatchOut, MatchPlayer, TurnOut } from '#lib/api/matches.ts';
import { isCricket, type CricketConfig } from '#lib/engine/cricket.ts';
import { playCricket } from '#lib/engine/cricketmatch.ts';
import { suggest, type Suggestion } from '#lib/engine/checkout.ts';
import {
	averageOf,
	countdownTurn,
	isX01,
	replay,
	startOf,
	type GameConfig,
	type MatchView,
	type Turn
} from '#lib/engine/match.ts';
import { isIn, legStarter, matchState, type Dart } from '#lib/engine/x01.ts';
import type { Op } from './outbox.ts';

/** A committed turn with the id the server knows it by. */
export interface LocalTurn {
	id: string;
	turn: Turn;
}

export function engineTurn(turn: TurnOut): Turn {
	return turn.darts.length > 0 ? { darts: turn.darts } : { total: turn.total };
}

/** All turns of the match in play order (legs in index order). */
export function serverTurns(match: MatchOut): LocalTurn[] {
	return [...match.legs]
		.sort((a, b) => a.index - b.index)
		.flatMap((leg) =>
			[...leg.turns].sort((a, b) => a.ord - b.ord).map((t) => ({ id: t.id, turn: engineTurn(t) }))
		);
}

export function opTurn(op: Op): Turn | null {
	if (op.kind !== 'turn') return null;
	return op.darts ? { darts: op.darts } : { total: op.total ?? 0 };
}

function play(config: GameConfig, seats: number, turns: LocalTurn[]) {
	try {
		return replay(
			config,
			seats,
			turns.map((t) => t.turn)
		);
	} catch {
		return null;
	}
}

/**
 * Local state = the server's turns plus the queued operations that still apply. Operations already
 * on the server are skipped; the first one that no longer fits (and everything after it) is dropped.
 */
export function applyQueue(
	match: MatchOut,
	ops: readonly Op[]
): { turns: LocalTurn[]; ops: Op[]; dropped: number } {
	const seats = match.players.length;
	const turns = serverTurns(match);
	const known = new Set(turns.map((t) => t.id));
	const kept: Op[] = [];
	let dropped = 0;

	for (let i = 0; i < ops.length; i++) {
		const op = ops[i];
		if (op.kind === 'turn') {
			if (known.has(op.id)) continue;
			const before = play(match.config, seats, turns);
			const next = { id: op.id, turn: opTurn(op)! };
			if (
				!before ||
				before.matchFinished ||
				before.currentSeat !== op.seat ||
				before.legIndex !== op.legIndex ||
				!play(match.config, seats, [...turns, next])
			) {
				dropped += ops.length - i;
				break;
			}
			turns.push(next);
			known.add(op.id);
			kept.push(op);
		} else {
			if (turns.at(-1)?.id !== op.turnId) continue;
			turns.pop();
			known.delete(op.turnId);
			kept.push(op);
		}
	}
	return { turns, ops: kept, dropped };
}

/** The turn a seat threw last, for checking it was entered correctly. */
export interface LastTurn {
	/** Points it scored, 0 for a bust; in Cricket its marks, in Around the Clock the numbers it moved on. */
	scored: number;
	isBust: boolean;
	/** Empty when the turn was entered as a total. */
	darts: readonly Dart[];
}

/**
 * In Cricket `average` is marks per round and `highestTurn` the most marks in a turn. In Around the
 * Clock they are the hit rate in percent and the most numbers.
 */
export interface SeatStats {
	points: number;
	darts: number;
	/** 3-dart average over the whole match; 0 before the first dart. */
	average: number;
	highestTurn: number;
	/** Score left before the checkout turn, or null with no checkout. */
	bestCheckout: number | null;
	/** Fewest darts in a leg this seat won, or null. A total counts as three. */
	bestLeg: number | null;
	legsWon: number;
	/** Null before the seat's first turn. Carries over into the next leg. */
	last: LastTurn | null;
}

function noStats(): SeatStats {
	return {
		points: 0,
		darts: 0,
		average: 0,
		highestTurn: 0,
		bestCheckout: null,
		bestLeg: null,
		legsWon: 0,
		last: null
	};
}

function cricketStats(config: CricketConfig, seats: number, turns: readonly Turn[]): SeatStats[] {
	const stats = Array.from({ length: seats }, noStats);
	playCricket(config, seats, turns, ({ seat, darts, result }) => {
		const s = stats[seat];
		const marks = (s.average * s.darts) / 3 + result.marks;
		s.points += result.points;
		s.darts += darts.length;
		s.average = (marks * 3) / s.darts;
		s.highestTurn = Math.max(s.highestTurn, result.marks);
		s.last = { scored: result.marks, isBust: false, darts };
		if (result.state.winner !== null) s.legsWon++;
	});
	return stats;
}

/** Match-wide figures per seat. A quick-entry total counts as three darts, a bust as zero points. */
export function matchStats(config: GameConfig, seats: number, turns: readonly Turn[]): SeatStats[] {
	if (isCricket(config)) return cricketStats(config, seats, turns);
	const stats = Array.from({ length: seats }, noStats);
	const start = startOf(config);
	const remaining = new Array<number>(seats).fill(start);
	const counted = new Array<number>(seats).fill(0);
	const legDarts = new Array<number>(seats).fill(0);
	const winners: number[] = [];
	let seat = legStarter(0, seats);

	for (const turn of turns) {
		const before = remaining[seat];
		const { result: r, ...thrown } = countdownTurn(config, before, turn);
		const scored = before - r.remainingAfter;
		const s = stats[seat];
		s.points += scored;
		s.darts += thrown.darts;
		legDarts[seat] += thrown.darts;
		counted[seat] += thrown.counted;
		s.highestTurn = Math.max(s.highestTurn, scored);
		s.last = { scored, isBust: r.isBust, darts: turn.darts ?? [] };
		remaining[seat] = r.remainingAfter;
		if (r.isCheckout) {
			s.legsWon++;
			s.bestCheckout = Math.max(s.bestCheckout ?? 0, before);
			s.bestLeg = Math.min(s.bestLeg ?? Infinity, legDarts[seat]);
			winners.push(seat);
			if (matchState(config, seats, winners).winner !== null) break;
			remaining.fill(start);
			legDarts.fill(0);
			seat = legStarter(winners.length, seats);
		} else {
			seat = (seat + 1) % seats;
		}
	}
	stats.forEach((s, i) => (s.average = averageOf(config, counted[i], s.darts)));
	return stats;
}

/** What to throw with the darts still in hand, or null when the turn or the match is over. */
export function suggestFor(view: MatchView, players: readonly MatchPlayer[]): Suggestion | null {
	const { config, pendingResult, dartsInHand } = view;
	if (!isX01(config) || view.matchFinished || dartsInHand === 0) return null;
	if (pendingResult?.isBust || pendingResult?.isCheckout) return null;
	const left = view.seats[view.currentSeat].liveRemaining;
	if (!isIn(config, left)) return null;
	return suggest(left, dartsInHand, config.outRule, players[view.currentSeat].favouriteDouble);
}
