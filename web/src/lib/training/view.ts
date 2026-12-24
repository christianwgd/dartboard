// How training is put into words and numbers, without any UI.
import type { components } from '#lib/api/schema.d.ts';
import type { DrillName, Level, Ring } from '#lib/engine/training.ts';

export type Training = components['schemas']['TrainingOut'];
export type Session = components['schemas']['TrainingSessionOut'];
export type DoubleRate = Training['doubles'][number];

export const DRILLS: { value: DrillName; label: string }[] = [
	{ value: 'bobs27', label: "Bob's 27" },
	{ value: 'checkout', label: 'Checkouts' },
	{ value: 'number', label: '100 darts' }
];

export const ABOUT: Record<DrillName, string> = {
	bobs27:
		'Start on 27 points and throw three darts at every double from 1 to 20, then the bull. A hit adds the double. Three misses take it off, and at 0 it is over.',
	checkout: 'Ten finishes, three darts each, ending on a double. How many do you make?',
	number:
		'100 darts at one field. On a whole number a double counts two points and a treble three; on a double or treble every hit counts one.'
};

export const LEVELS: { value: Level; label: string }[] = [
	{ value: '40', label: '2-40' },
	{ value: '80', label: '41-80' },
	{ value: '120', label: '81-120' },
	{ value: '170', label: '121-170' }
];

export const RINGS: { value: Ring; label: string }[] = [
	{ value: 'any', label: 'All of it' },
	{ value: 'double', label: 'Double' },
	{ value: 'treble', label: 'Treble' }
];

/** "D16", "Bull" for the double of the bull, "25" for all of it. */
export function fieldLabel(variant: string): string {
	return variant === 'D25' ? 'Bull' : variant;
}

export function title(drill: DrillName, variant: string): string {
	if (drill === 'bobs27') return "Bob's 27";
	if (drill === 'number') return `100 darts at ${fieldLabel(variant)}`;
	return `Checkouts ${LEVELS.find((l) => l.value === variant)?.label ?? ''}`;
}

/** Bob's 27 that ended early: the double it ended on. A 0 alone would not show who got further. */
export function outAt(score: number, darts: number): string | null {
	return score > 0 ? null : fieldLabel(`D${darts === 63 ? 25 : darts / 3}`);
}

/** Of the same game, newest first. */
export function sameGame(
	sessions: readonly Session[],
	drill: DrillName,
	variant: string
): Session[] {
	return sessions.filter((s) => s.drill === drill && s.variant === variant);
}

export function bestOf(sessions: readonly Session[]): number | null {
	return sessions.length > 0 ? Math.max(...sessions.map((s) => s.score)) : null;
}

const ENOUGH_DARTS = 15;
/** A double thrown at a few times says little, so it is pulled towards the player's usual rate. */
const PULL = 10;
const CLEARLY_WORSE = 0.8;

/** The double that lags behind the others, if one clearly does. */
export function weakDouble(doubles: readonly DoubleRate[]): DoubleRate | null {
	const darts = doubles.reduce((sum, d) => sum + d.darts, 0);
	const usual = doubles.reduce((sum, d) => sum + d.hits, 0) / Math.max(1, darts);
	let weakest: DoubleRate | null = null;
	let lowest = usual * CLEARLY_WORSE;
	for (const d of doubles) {
		const rate = (d.hits + PULL * usual) / (d.darts + PULL);
		if (d.darts >= ENOUGH_DARTS && rate < lowest) {
			weakest = d;
			lowest = rate;
		}
	}
	return weakest;
}
