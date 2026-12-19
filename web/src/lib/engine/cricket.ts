// Cricket rules in pure TypeScript. Mirrors games/cricket.py, which explains them; both run
// shared/cricket-vectors.json.
import { MAX_DARTS, MAX_SEATS, validateDart, type Dart } from './x01.ts';

export const FIELDS = [20, 19, 18, 17, 16, 15, 25] as const;
/** Marks that close a field. */
export const CLOSED = 3;

/** The most marks in one turn: three trebles that all count. */
export const MAX_MARKS = 9;

export type Scoring = 'standard' | 'cutthroat' | 'none';

export interface CricketConfig {
	scoring: Scoring;
	legsToWin: number;
	setsToWin: number | null;
}

export function isCricket(config: object): config is CricketConfig {
	return 'scoring' in config;
}

export interface LegState {
	/** Per seat, the marks (0-3) on each of FIELDS. */
	marks: readonly (readonly number[])[];
	points: readonly number[];
	winner: number | null;
}

export interface CricketTurn {
	state: LegState;
	/** Marks that counted: they closed a field or scored. */
	marks: number;
	/** Points scored; in cutthroat counted once, however many players get them. */
	points: number;
}

export function newLeg(seats: number): LegState {
	if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) {
		throw new Error('a match has 1 to 8 players');
	}
	return {
		marks: Array.from({ length: seats }, () => FIELDS.map(() => 0)),
		points: new Array<number>(seats).fill(0),
		winner: null
	};
}

function hasWon(
	scoring: Scoring,
	marks: readonly (readonly number[])[],
	points: readonly number[],
	seat: number
): boolean {
	if (marks[seat].some((m) => m < CLOSED)) return false;
	return points[seat] === (scoring === 'cutthroat' ? Math.min(...points) : Math.max(...points));
}

/** Throw 1 to 3 darts for `seat`. Throws for impossible input, also for darts after the win. */
export function applyCricketTurn(
	state: LegState,
	seat: number,
	config: Pick<CricketConfig, 'scoring'>,
	darts: readonly Dart[]
): CricketTurn {
	if (state.winner !== null) throw new Error('leg is already finished');
	if (!Number.isInteger(seat) || seat < 0 || seat >= state.points.length) {
		throw new Error(`unknown seat ${seat}`);
	}
	if (darts.length < 1 || darts.length > MAX_DARTS) throw new Error('a turn has 1 to 3 darts');
	for (const d of darts) validateDart(d);

	const marks = state.marks.map((row) => [...row]);
	const points = [...state.points];
	let counted = 0;
	let scored = 0;
	let winner: number | null = null;
	for (const { segment, multiplier } of darts) {
		if (winner !== null) throw new Error('darts thrown after the turn was already over');
		const field = FIELDS.indexOf(segment as (typeof FIELDS)[number]);
		if (field >= 0) {
			const closing = Math.min(multiplier, CLOSED - marks[seat][field]);
			marks[seat][field] += closing;
			counted += closing;
			const extra = multiplier - closing;
			const open = marks.flatMap((row, s) => (row[field] < CLOSED ? [s] : []));
			if (extra > 0 && open.length > 0 && config.scoring !== 'none') {
				counted += extra;
				scored += extra * segment;
				for (const s of config.scoring === 'cutthroat' ? open : [seat])
					points[s] += extra * segment;
			}
		}
		// After every dart, a miss too: in cutthroat another player's points can put the thrower ahead.
		if (hasWon(config.scoring, marks, points, seat)) winner = seat;
	}
	return { state: { marks, points, winner }, marks: counted, points: scored };
}

/** Replay a leg from its turns, in order. Returns every turn's result. */
export function playLeg(
	config: Pick<CricketConfig, 'scoring'>,
	seats: number,
	turns: readonly (readonly Dart[])[],
	starter = 0
): CricketTurn[] {
	let state = newLeg(seats);
	return turns.map((darts, i) => {
		const result = applyCricketTurn(state, (starter + i) % seats, config, darts);
		state = result.state;
		return result;
	});
}
