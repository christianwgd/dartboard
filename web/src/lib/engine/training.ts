// Rules of the training games in pure TypeScript. Mirrors games/training.py, which explains them; both
// run shared/training-vectors.json.
import {
	applyTurn,
	DEFAULT_CONFIG,
	isCheckoutTotal,
	MAX_DARTS,
	validateDart,
	type Dart
} from './x01.ts';

const BULL = 25;
const START = 27;
export const FINISHES = 10;
export const NUMBER_DARTS = 100;

export type DrillName = 'bobs27' | 'checkout' | 'number';
export type Level = '40' | '80' | '120' | '170';
export type Ring = 'any' | 'double' | 'treble';

export type Drill =
	| { name: 'bobs27' }
	| { name: 'checkout'; level: Level; finishes: readonly number[] }
	| { name: 'number'; target: number; ring: Ring };

export const RANGES: Record<Level, readonly [number, number]> = {
	'40': [2, 40],
	'80': [41, 80],
	'120': [81, 120],
	'170': [121, 170]
};

const BOBS27_TARGETS = [...Array.from({ length: 20 }, (_, i) => i + 1), BULL];

/** What can be compared over time: finishes of one level, or one field. */
export function variantOf(drill: Drill): string {
	if (drill.name === 'checkout') return drill.level;
	if (drill.name === 'number') return fieldName(drill.target, drill.ring);
	return '';
}

function fieldName(target: number, ring: Ring): string {
	return { any: '', double: 'D', treble: 'T' }[ring] + target;
}

/** Up to three darts that belong together. */
export interface Round {
	/** The number, or the score to finish. */
	target: number;
	darts: Dart[];
	hits: number;
	/** What it did to the score. */
	change: number;
}

export interface Progress {
	/** Every round so far; the last one is open unless the game is over. */
	rounds: Round[];
	score: number;
	/** Darts that hit, or finishes made. */
	hits: number;
	thrown: number;
	/** Checkout trainer: what is left of the open finish. */
	left: number | null;
	done: boolean;
}

function check(drill: Drill): void {
	if (drill.name === 'checkout') {
		const [low, high] = RANGES[drill.level];
		const fits = (n: number) => n >= low && n <= high && isCheckoutTotal('double', n);
		if (drill.finishes.length !== FINISHES || !drill.finishes.every(fits)) {
			throw new Error(`this needs ${FINISHES} finishes from ${low} to ${high}`);
		}
	}
	if (drill.name === 'number') {
		const { target, ring } = drill;
		const number = Number.isInteger(target) && target >= 1 && target <= 20;
		if (!number && !(target === BULL && ring !== 'treble')) {
			throw new Error('there is no such field on the board');
		}
	}
}

/** Where a game stands after `darts`. Throws for impossible input, also for darts after the end. */
export function progress(drill: Drill, darts: readonly Dart[]): Progress {
	check(drill);
	const targets =
		drill.name === 'bobs27'
			? BOBS27_TARGETS
			: drill.name === 'checkout'
				? drill.finishes
				: Array<number>(Math.ceil(NUMBER_DARTS / MAX_DARTS)).fill(drill.target);
	const open = (target: number): Round => ({ target, darts: [], hits: 0, change: 0 });
	const rounds = [open(targets[0])];
	let score = drill.name === 'bobs27' ? START : 0;
	let hits = 0;
	let left = drill.name === 'checkout' ? targets[0] : null;
	let done = false;

	for (const [i, d] of darts.entries()) {
		validateDart(d);
		if (done) throw new Error('darts thrown after the game was over');
		const round = rounds[rounds.length - 1];
		round.darts.push(d);
		let over = round.darts.length === MAX_DARTS;
		if (drill.name === 'bobs27') {
			if (d.segment === round.target && d.multiplier === 2) round.hits++;
			if (over) round.change = 2 * round.target * (round.hits || -1);
		} else if (drill.name === 'checkout') {
			const result = applyTurn(round.target, DEFAULT_CONFIG, { darts: round.darts });
			left = result.remainingAfter;
			if (result.isCheckout) round.hits = round.change = 1;
			over ||= result.isBust || result.isCheckout;
		} else {
			const ring = { any: d.multiplier, double: 2, treble: 3 }[drill.ring];
			if (d.segment === round.target && d.multiplier === ring) {
				round.hits++;
				round.change += drill.ring === 'any' ? d.multiplier : 1;
				score += drill.ring === 'any' ? d.multiplier : 1;
				hits++;
			}
			over ||= i + 1 === NUMBER_DARTS;
		}
		if (!over) continue;
		if (drill.name !== 'number') {
			score = Math.max(0, score + round.change);
			hits += round.hits;
		}
		done = rounds.length === targets.length || (drill.name === 'bobs27' && score === 0);
		if (!done) {
			rounds.push(open(targets[rounds.length]));
			if (left !== null) left = targets[rounds.length - 1];
		}
	}
	return { rounds, score, hits, thrown: darts.length, left, done };
}

/** Ten finishes of a level, without repeats while there are enough. */
export function drawFinishes(level: Level, random: () => number = Math.random): number[] {
	const [low, high] = RANGES[level];
	const pool: number[] = [];
	for (let n = low; n <= high; n++) if (isCheckoutTotal('double', n)) pool.push(n);
	return Array.from(
		{ length: FINISHES },
		() => pool.splice(Math.floor(random() * pool.length), 1)[0]
	);
}
