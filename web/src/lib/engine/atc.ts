// Rules of Around the Clock in pure TypeScript. Mirrors games/atc.py, which explains them; both run
// shared/atc-vectors.json.
import { MAX_DARTS, validateDart, type Dart } from './x01.ts';

const NUMBERS = 20;
const BULL = 25;

/** What a hit is worth: one number, its multiplier, or one number with doubles only. */
export type Advance = 'one' | 'multiplier' | 'doubles';

export interface AtcConfig {
	advance: Advance;
	/** The bull comes after 20. */
	bull: boolean;
	legsToWin: number;
	setsToWin: number | null;
}

type Rules = Pick<AtcConfig, 'advance' | 'bull'>;

export function isAtc(config: object): config is AtcConfig {
	return 'advance' in config;
}

/** What everyone has left at the start of a leg. */
export function atcStart({ bull }: Pick<AtcConfig, 'bull'>): number {
	return NUMBERS + (bull ? 1 : 0);
}

/** The number to hit next (25 is the bull), or null when everything is hit. */
export function atcTarget(config: Pick<AtcConfig, 'bull'>, left: number): number | null {
	if (left === 0) return null;
	const number = atcStart(config) - left + 1;
	return number <= NUMBERS ? number : BULL;
}

export interface AtcTurn {
	left: number;
	/** Darts that counted. */
	hits: number;
	/** Numbers moved on; more than the hits when multipliers count. */
	moved: number;
}

function moves(config: Rules, left: number, { segment, multiplier }: Dart): number {
	if (segment !== atcTarget(config, left)) return 0;
	if (config.advance === 'doubles') return multiplier === 2 ? 1 : 0;
	if (config.advance === 'one' || segment === BULL) return 1;
	return Math.min(multiplier, NUMBERS + 1 - segment);
}

/** Throw 1 to 3 darts. Throws for impossible input, also for darts after the win. */
export function applyAtcTurn(left: number, config: Rules, darts: readonly Dart[]): AtcTurn {
	if (!Number.isInteger(left) || left < 1 || left > atcStart(config)) {
		throw new Error(left === 0 ? 'leg is already finished' : `cannot have ${left} left`);
	}
	if (darts.length < 1 || darts.length > MAX_DARTS) throw new Error('a turn has 1 to 3 darts');
	let now = left;
	let hits = 0;
	for (const d of darts) {
		validateDart(d);
		if (now === 0) throw new Error('darts thrown after the turn was already over');
		const step = moves(config, now, d);
		now -= step;
		if (step > 0) hits++;
	}
	return { left: now, hits, moved: left - now };
}
