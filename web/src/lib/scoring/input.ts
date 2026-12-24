// Turn input on the keypads, without any UI: modifiers, correcting a dart, and the total pad.
import type { Judge } from '#lib/engine/match.ts';
import {
	applyTurn,
	dart,
	IMPOSSIBLE_TOTALS,
	MAX_DARTS,
	MAX_TURN_TOTAL,
	type Dart,
	type X01Config
} from '#lib/engine/x01.ts';

export type Modifier = 'single' | 'double' | 'treble';

/** What the number keypad works on: a match, or a training game. */
export interface NumberInput {
	readonly modifier: Modifier;
	readonly undoable: boolean;
	pressNumber(segment: number): void;
	pressMiss(): void;
	toggle(pressed: 'double' | 'treble'): void;
	undo(): void;
}

/** Pressing the active modifier again turns it off. */
export function toggleModifier(current: Modifier, pressed: 'double' | 'treble'): Modifier {
	return current === pressed ? 'single' : pressed;
}

const MULTIPLIER: Record<Modifier, number> = { single: 1, double: 2, treble: 3 };

/** The dart a number key gives under the armed modifier, or null for a combination that does not exist. */
export function dartFor(segment: number, modifier: Modifier): Dart | null {
	if (segment === 25) return modifier === 'treble' ? null : dart(25, MULTIPLIER[modifier]);
	if (!Number.isInteger(segment) || segment < 1 || segment > 20) return null;
	return dart(segment, MULTIPLIER[modifier]);
}

export const MISS: Dart = dart(0, 0);

export type TurnEnd = 'bust' | 'checkout' | 'darts' | null;

export interface Entered {
	darts: Dart[];
	/** Why the turn is over, or null while darts remain. */
	ended: TurnEnd;
}

/**
 * Put `d` into the turn in progress: at `index` when correcting a dart, otherwise at the end. Darts
 * after a turn-ending dart (bust or checkout) are dropped, since they cannot have been thrown.
 */
export function enterDart(
	pending: readonly Dart[],
	d: Dart,
	judge: Judge,
	index: number | null = null
): Entered {
	const darts = [...pending];
	if (index !== null && index >= 0 && index < darts.length) darts[index] = d;
	else darts.push(d);
	for (let count = 1; count <= Math.min(darts.length, MAX_DARTS); count++) {
		const result = judge(darts.slice(0, count));
		if (result.isCheckout) return { darts: darts.slice(0, count), ended: 'checkout' };
		if (result.isBust) return { darts: darts.slice(0, count), ended: 'bust' };
	}
	const kept = darts.slice(0, MAX_DARTS);
	return { darts: kept, ended: kept.length === MAX_DARTS ? 'darts' : null };
}

export const MAX_TOTAL_DIGITS = 3;

export function pressDigit(text: string, digit: number): string {
	if (text.length >= MAX_TOTAL_DIGITS) return text;
	if (text === '0') return String(digit);
	return text + digit;
}

export function pressBackspace(text: string): string {
	return text.slice(0, -1);
}

export type TotalCheck =
	| { ok: false; message: string | null }
	| { ok: true; total: number; bust: boolean; checkout: boolean };

/**
 * Whether the typed digits can be entered as the total of a turn. Impossible totals are rejected
 * with a reason; a total that is too high for the score left is allowed and shows as a bust.
 */
export function checkTotal(text: string, remaining: number, config: X01Config): TotalCheck {
	if (text === '') return { ok: false, message: null };
	const total = Number(text);
	if (total > MAX_TURN_TOTAL)
		return { ok: false, message: `${MAX_TURN_TOTAL} is the most in one turn` };
	if (IMPOSSIBLE_TOTALS.has(total)) {
		return { ok: false, message: `${total} cannot be scored with three darts` };
	}
	const result = applyTurn(remaining, config, { total });
	return { ok: true, total, bust: result.isBust, checkout: result.isCheckout };
}
