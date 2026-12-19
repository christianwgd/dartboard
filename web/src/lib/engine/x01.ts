// X01 rules in pure TypeScript. Mirrors games/x01.py; both run shared/x01-vectors.json.
// A dart is { segment, multiplier }: segment 0 (miss, multiplier 0), 1-20 or 25 (bull),
// multiplier 1 single, 2 double, 3 treble (not for the bull). Bull is 25 single, 50 double.

export type InRule = 'straight' | 'double';
export type OutRule = 'straight' | 'double' | 'master';

export interface Dart {
	segment: number;
	multiplier: number;
}

export interface X01Config {
	start: number;
	inRule: InRule;
	outRule: OutRule;
	legsToWin: number;
	setsToWin: number | null;
}

export interface TurnResult {
	remainingAfter: number;
	isBust: boolean;
	isCheckout: boolean;
}

export interface MatchState {
	legs: number[];
	sets: number[];
	winner: number | null;
}

export const MAX_TURN_TOTAL = 180;
export const MAX_DARTS = 3;
export const MAX_SEATS = 8;

/** Totals that cannot be scored with three darts. */
export const IMPOSSIBLE_TOTALS: ReadonlySet<number> = new Set([
	163, 166, 169, 172, 173, 175, 176, 178, 179
]);

export const DEFAULT_CONFIG: X01Config = {
	start: 501,
	inRule: 'straight',
	outRule: 'double',
	legsToWin: 1,
	setsToWin: null
};

/** Build a validated config; missing keys use the defaults. Accepts camelCase keys. */
export function makeConfig(partial: Partial<X01Config> = {}): X01Config {
	const config = { ...DEFAULT_CONFIG, ...partial };
	if (config.inRule !== 'straight' && config.inRule !== 'double') {
		throw new Error(`unknown inRule ${String(config.inRule)}`);
	}
	if (!['straight', 'double', 'master'].includes(config.outRule)) {
		throw new Error(`unknown outRule ${String(config.outRule)}`);
	}
	if (!Number.isInteger(config.start) || config.start < 2) {
		throw new Error('start must be at least 2');
	}
	if (!Number.isInteger(config.legsToWin) || config.legsToWin < 1) {
		throw new Error('legsToWin must be at least 1');
	}
	if (config.setsToWin !== null && (!Number.isInteger(config.setsToWin) || config.setsToWin < 1)) {
		throw new Error('setsToWin must be at least 1');
	}
	return config;
}

/** Build a config from the snake_case JSON used by the API and the shared vectors. */
export function configFromJson(data: Record<string, unknown> = {}): X01Config {
	const partial: Partial<X01Config> = {};
	if ('start' in data) partial.start = data.start as number;
	if ('in_rule' in data) partial.inRule = data.in_rule as InRule;
	if ('out_rule' in data) partial.outRule = data.out_rule as OutRule;
	if ('legs_to_win' in data) partial.legsToWin = data.legs_to_win as number;
	if ('sets_to_win' in data) partial.setsToWin = data.sets_to_win as number | null;
	return makeConfig(partial);
}

export function dart(segment: number, multiplier: number): Dart {
	return { segment, multiplier };
}

export function validateDart(d: Dart): void {
	const { segment, multiplier } = d;
	let valid: boolean;
	if (segment === 0) valid = multiplier === 0;
	else if (segment === 25) valid = multiplier === 1 || multiplier === 2;
	else
		valid =
			Number.isInteger(segment) &&
			segment >= 1 &&
			segment <= 20 &&
			Number.isInteger(multiplier) &&
			multiplier >= 1 &&
			multiplier <= 3;
	if (!valid) throw new Error(`invalid dart ${segment}x${multiplier}`);
}

export function dartPoints(d: Dart): number {
	validateDart(d);
	return d.segment * d.multiplier;
}

export function validateTotal(total: number): void {
	if (!Number.isInteger(total) || total < 0 || total > MAX_TURN_TOTAL) {
		throw new Error(`turn total ${total} out of range`);
	}
	if (IMPOSSIBLE_TOTALS.has(total)) {
		throw new Error(`turn total ${total} cannot be scored with three darts`);
	}
}

/** Whether the player has started scoring (only relevant for double-in; a bust reverts opening too). */
export function isIn(config: X01Config, remaining: number): boolean {
	return config.inRule === 'straight' || remaining < config.start;
}

function finishes(config: X01Config, d: Dart): boolean {
	if (config.outRule === 'straight') return true;
	if (config.outRule === 'double') return d.multiplier === 2;
	return d.multiplier === 2 || d.multiplier === 3;
}

const DART_SCORES: readonly number[] = [
	...new Set([
		0,
		25,
		50,
		...[1, 2, 3].flatMap((m) => Array.from({ length: 20 }, (_, i) => (i + 1) * m))
	])
];

function checkoutTotals(outRule: 'double' | 'master'): ReadonlySet<number> {
	const last = new Set([50, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 2)]);
	if (outRule === 'master') for (let i = 1; i <= 20; i++) last.add(i * 3);
	const totals = new Set<number>();
	for (const a of DART_SCORES)
		for (const b of DART_SCORES) for (const c of last) totals.add(a + b + c);
	return totals;
}

const checkoutCache: Partial<Record<'double' | 'master', ReadonlySet<number>>> = {};

/** Whether `total` can finish a leg in one turn (up to three darts) under the out rule. Built on first use. */
export function isCheckoutTotal(outRule: 'double' | 'master', total: number): boolean {
	const totals = (checkoutCache[outRule] ??= checkoutTotals(outRule));
	return totals.has(total);
}

function deadEnd(config: X01Config, remaining: number): boolean {
	return remaining === 1 && config.outRule !== 'straight';
}

/**
 * Apply one turn to `remaining`. Give either `total` (quick entry, darts unknown; reaching 0 is a
 * checkout and the player is assumed to be in) or `darts` (1-3). Throws for impossible input,
 * including darts thrown after a checkout or a bust.
 */
export function applyTurn(
	remaining: number,
	config: X01Config,
	input: { total: number; darts?: undefined } | { darts: readonly Dart[]; total?: undefined }
): TurnResult {
	const { total, darts } = input;
	if ((total === undefined) === (darts === undefined)) {
		throw new Error('give exactly one of total or darts');
	}
	if (remaining === 0) throw new Error('leg is already finished');
	if (remaining < 0 || deadEnd(config, remaining)) {
		throw new Error(`invalid remaining score ${remaining}`);
	}
	return total !== undefined
		? applyTotal(remaining, config, total)
		: applyDarts(remaining, config, darts as readonly Dart[]);
}

function applyTotal(remaining: number, config: X01Config, total: number): TurnResult {
	validateTotal(total);
	const after = remaining - total;
	if (after === 0 && config.outRule !== 'straight' && !isCheckoutTotal(config.outRule, total)) {
		throw new Error(`${total} cannot be checked out with ${config.outRule} out`);
	}
	if (after < 0 || deadEnd(config, after)) {
		return { remainingAfter: remaining, isBust: true, isCheckout: false };
	}
	return { remainingAfter: after, isBust: false, isCheckout: after === 0 };
}

function applyDarts(remaining: number, config: X01Config, darts: readonly Dart[]): TurnResult {
	if (darts.length < 1 || darts.length > MAX_DARTS) throw new Error('a turn has 1 to 3 darts');
	for (const d of darts) validateDart(d);

	let current = remaining;
	let opened = isIn(config, remaining);
	for (let i = 0; i < darts.length; i++) {
		const d = darts[i];
		if (!opened) {
			if (d.multiplier !== 2) continue;
			opened = true;
		}
		const after = current - d.segment * d.multiplier;
		if (after < 0 || deadEnd(config, after) || (after === 0 && !finishes(config, d))) {
			ensureLast(darts, i);
			return { remainingAfter: remaining, isBust: true, isCheckout: false };
		}
		current = after;
		if (after === 0) {
			ensureLast(darts, i);
			return { remainingAfter: 0, isBust: false, isCheckout: true };
		}
	}
	return { remainingAfter: current, isBust: false, isCheckout: false };
}

function ensureLast(darts: readonly Dart[], index: number): void {
	if (index !== darts.length - 1) throw new Error('darts thrown after the turn was already over');
}

/** Seat that throws first in a leg; `legIndex` counts legs in the match from 0 and seats rotate. */
export function legStarter(legIndex: number, numPlayers: number, firstStarter = 0): number {
	if (numPlayers < 1) throw new Error('need at least one player');
	return (((firstStarter + legIndex) % numPlayers) + numPlayers) % numPlayers;
}

/** Seat of the first checkout in `turns` (`[seat, isCheckout]` in play order), or null. */
export function legWinner(turns: Iterable<readonly [number, boolean]>): number | null {
	for (const [seat, isCheckout] of turns) if (isCheckout) return seat;
	return null;
}

/** Derive the match score from the winning seat of every finished leg, in order. */
export function matchState(
	config: Pick<X01Config, 'legsToWin' | 'setsToWin'>,
	numPlayers: number,
	legWinners: Iterable<number>
): MatchState {
	if (!Number.isInteger(numPlayers) || numPlayers < 1 || numPlayers > MAX_SEATS) {
		throw new Error('a match has 1 to 8 players');
	}
	let legs = new Array<number>(numPlayers).fill(0);
	const sets = new Array<number>(numPlayers).fill(0);
	let winner: number | null = null;
	for (const seat of legWinners) {
		if (winner !== null) throw new Error('leg recorded after the match was decided');
		if (!Number.isInteger(seat) || seat < 0 || seat >= numPlayers) {
			throw new Error(`unknown seat ${seat}`);
		}
		legs[seat]++;
		if (legs[seat] < config.legsToWin) continue;
		if (config.setsToWin === null) {
			winner = seat;
			continue;
		}
		sets[seat]++;
		if (sets[seat] >= config.setsToWin) winner = seat;
		else legs = new Array<number>(numPlayers).fill(0);
	}
	return { legs, sets, winner };
}
