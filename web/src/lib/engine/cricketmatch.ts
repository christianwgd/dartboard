// A whole Cricket match from its turns, in the same shape X01 has, so that the scoring screen, undo
// and the watch page work for both.
import {
	applyCricketTurn,
	newLeg,
	type CricketConfig,
	type CricketTurn,
	type LegState
} from './cricket.ts';
import type { MatchView, Pending, SeatView, Turn } from './match.ts';
import { legStarter, matchState, MAX_DARTS, type Dart } from './x01.ts';

export interface PlayedTurn {
	seat: number;
	darts: readonly Dart[];
	result: CricketTurn;
}

interface Played {
	leg: LegState;
	seat: number;
	starter: number;
	/** Seats that won a leg, in order. */
	winners: number[];
	decided: boolean;
	/** The turns of the leg that is shown: the open one, or the last one of a finished match. */
	current: PlayedTurn[];
}

/** Plays all turns in order; `visit` sees every one of them. */
export function playCricket(
	config: CricketConfig,
	seats: number,
	turns: readonly Turn[],
	visit?: (turn: PlayedTurn) => void
): Played {
	const winners: number[] = [];
	let leg = newLeg(seats);
	let starter = legStarter(0, seats);
	let seat = starter;
	let current: PlayedTurn[] = [];
	let decided = false;
	for (const turn of turns) {
		if (decided) throw new Error('turn recorded after the match was decided');
		if (!turn.darts) throw new Error('Cricket needs the darts, not a total');
		const result = applyCricketTurn(leg, seat, config, turn.darts);
		const played = { seat, darts: turn.darts, result };
		visit?.(played);
		current.push(played);
		leg = result.state;
		if (leg.winner === null) {
			seat = (seat + 1) % seats;
			continue;
		}
		winners.push(seat);
		decided = matchState(config, seats, winners).winner !== null;
		if (decided) continue;
		leg = newLeg(seats);
		current = [];
		starter = legStarter(winners.length, seats);
		seat = starter;
	}
	return { leg, seat, starter, winners, decided, current };
}

export function replayCricket(
	config: CricketConfig,
	seats: number,
	turns: readonly Turn[],
	pending: Pending
): MatchView {
	const { leg, seat, starter, winners, decided, current } = playCricket(config, seats, turns);
	if (decided && pending.darts.length > 0) {
		throw new Error('darts entered after the match was decided');
	}
	const live = pending.darts.length > 0 ? applyCricketTurn(leg, seat, config, pending.darts) : null;
	const state = matchState(config, seats, winners);
	const shown = live?.state ?? leg;
	return {
		config,
		seats: leg.points.map((points, i): SeatView => {
			const mine = current.filter((t) => t.seat === i);
			const darts = mine.reduce((n, t) => n + t.darts.length, 0);
			const marks = mine.reduce((n, t) => n + t.result.marks, 0);
			return {
				remaining: points,
				liveRemaining: shown.points[i],
				marks: shown.marks[i],
				legs: state.legs[i],
				sets: state.sets[i],
				darts,
				points,
				average: darts > 0 ? (marks * MAX_DARTS) / darts : 0
			};
		}),
		legIndex: winners.length - (decided ? 1 : 0),
		legStarter: starter,
		currentSeat: seat,
		dartsInHand: decided ? 0 : MAX_DARTS - pending.darts.length,
		pending: pending.darts,
		pendingResult: live && {
			remainingAfter: live.state.points[seat],
			isBust: false,
			isCheckout: live.state.winner !== null
		},
		lastLegWinner: current.length === 0 || decided ? (winners.at(-1) ?? null) : null,
		winner: state.winner,
		matchFinished: state.winner !== null,
		turnCount: turns.length,
		leg,
		turnMarks: live?.marks ?? 0
	};
}
