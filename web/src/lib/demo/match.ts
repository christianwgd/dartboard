import type { LegOut, MatchDetail, MatchSummary, TurnBody, TurnOut } from '#lib/api/matches.ts';
import { countdownTurn, replay, type MatchView, type Turn } from '#lib/engine/match.ts';
import { isCricket } from '#lib/engine/cricket.ts';
import { matchStats, type SeatStats } from '#lib/scoring/model.ts';
import type { Player } from '#lib/session.svelte.ts';

type Start = Pick<MatchSummary, 'id' | 'mode' | 'config' | 'league'> & {
	createdById: number;
	players: Player[];
};

/** A match of the demo: keeps the turns and answers with the match the way the server would. */
export class DemoMatch {
	out: MatchDetail;
	#turns: TurnBody[] = [];

	constructor({ players, ...rest }: Start) {
		this.out = {
			...rest,
			status: 'live',
			createdAt: new Date().toISOString(),
			finishedAt: null,
			winnerPlayerId: null,
			players: players.map((p, seat) => ({
				seat,
				playerId: p.id,
				displayName: p.displayName,
				avatarUrl: p.avatarUrl ?? null,
				legsWon: 0,
				setsWon: 0,
				favouriteDouble: p.favouriteDouble,
				computerAverage: p.computerAverage
			})),
			legs: []
		};
		this.#build();
	}

	summary(): MatchSummary {
		return { ...this.out, legs: undefined } as MatchSummary;
	}

	stats(): SeatStats[] {
		return matchStats(this.out.config, this.out.players.length, this.#played());
	}

	/** False when the turn does not fit the match. The same turn again is fine. */
	record(turn: TurnBody): boolean {
		if (this.#turns.some((t) => t.id === turn.id)) return true;
		const view = this.#view();
		if (this.out.status !== 'live') return false;
		if (view.currentSeat !== turn.seat || view.legIndex !== turn.legIndex) return false;
		this.#turns.push(turn);
		this.#build();
		return true;
	}

	undo() {
		this.#turns.pop();
		this.#build();
	}

	abort() {
		this.out = { ...this.out, status: 'aborted', finishedAt: new Date().toISOString() };
	}

	#played(count = this.#turns.length): Turn[] {
		return this.#turns.slice(0, count).map(engineTurn);
	}

	#view(count?: number): MatchView {
		return replay(this.out.config, this.out.players.length, this.#played(count));
	}

	#build() {
		const { config } = this.out;
		const legs: LegOut[] = [];
		const sets = config.setsToWin !== null;
		let before = this.#view(0);
		const open = (view: MatchView) => {
			const tally = view.seats.reduce((sum, s) => sum + s.legs, 0);
			const setsDone = view.seats.reduce((sum, s) => sum + s.sets, 0);
			legs.push({
				id: legs.length + 1,
				index: legs.length,
				setNo: sets ? setsDone + 1 : null,
				ord: tally + 1,
				starterSeat: view.legStarter,
				winnerSeat: null,
				turns: []
			});
		};
		open(before);
		this.#turns.forEach((turn, i) => {
			const leg = legs[legs.length - 1];
			const after = this.#view(i + 1);
			const seat = before.currentSeat;
			const won = after.lastLegWinner === seat;
			const left = won ? 0 : after.seats[seat].remaining;
			const darts = turn.darts ?? [];
			const scored = Math.abs(before.seats[seat].remaining - left);
			const entry: TurnOut = {
				id: turn.id,
				seat,
				ord: leg.turns.length + 1,
				total: turn.darts ? scored : (turn.total ?? 0),
				remainingAfter: left,
				isBust:
					!isCricket(config) &&
					countdownTurn(config, before.seats[seat].remaining, engineTurn(turn)).result.isBust,
				isCheckout: won,
				dartsUsed: darts.length || 3,
				darts
			};
			leg.turns.push(entry);
			if (won) {
				leg.winnerSeat = seat;
				if (!after.matchFinished) open(after);
			}
			before = after;
		});
		const done = before.winner !== null;
		this.out = {
			...this.out,
			status: done ? 'done' : 'live',
			finishedAt: done ? new Date().toISOString() : null,
			winnerPlayerId: done ? this.out.players[before.winner!].playerId : null,
			players: this.out.players.map((p, seat) => ({
				...p,
				legsWon: legs.filter((l) => l.winnerSeat === seat).length,
				setsWon: before.seats[seat].sets
			})),
			legs
		};
	}
}

function engineTurn({ darts, total }: TurnBody): Turn {
	return darts ? { darts } : { total: total ?? 0 };
}
