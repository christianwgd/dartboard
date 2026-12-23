/** Geometry of the drawn dartboard: where each field lies and where a dart stands in it. */
import type { Dart } from '#lib/engine/x01.ts';

/** Clockwise from the top. */
export const ORDER = [
	20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5
] as const;

/** Radii. The doubles and trebles are wider than on a real board, so they read from across a room. */
export const R = {
	bull: 9,
	outer: 20,
	trebleIn: 92,
	trebleOut: 108,
	doubleIn: 152,
	doubleOut: 170,
	numbers: 188,
	edge: 206
} as const;

export interface Point {
	x: number;
	y: number;
}

/** A point at `radius`, `degrees` clockwise from the top. */
export function at(radius: number, degrees: number): Point {
	const a = (degrees * Math.PI) / 180;
	const round = (n: number) => Math.round(n * 100) / 100 + 0;
	return { x: round(radius * Math.sin(a)), y: round(-radius * Math.cos(a)) };
}

/** A piece of a ring from 9 degrees before `middle` to 9 degrees after it. */
export function ring(inner: number, outer: number, middle: number): string {
	const p = (r: number, d: number) => {
		const { x, y } = at(r, middle + d);
		return `${x} ${y}`;
	};
	return `M${p(inner, -9)}L${p(outer, -9)}A${outer} ${outer} 0 0 1 ${p(outer, 9)}L${p(inner, 9)}A${inner} ${inner} 0 0 0 ${p(inner, -9)}Z`;
}

function disc(radius: number): string {
	return `M0 ${-radius}A${radius} ${radius} 0 1 1 0 ${radius}A${radius} ${radius} 0 1 1 0 ${-radius}Z`;
}

function angle(segment: number): number {
	return ORDER.indexOf(segment as (typeof ORDER)[number]) * 18;
}

/** The outline of the field a dart scored in, or null for a miss. */
export function field({ segment, multiplier }: Dart): string | null {
	if (segment === 0 || multiplier === 0) return null;
	if (segment === 25) return multiplier === 2 ? disc(R.bull) : disc(R.outer) + disc(R.bull);
	const middle = angle(segment);
	if (multiplier === 3) return ring(R.trebleIn, R.trebleOut, middle);
	if (multiplier === 2) return ring(R.doubleIn, R.doubleOut, middle);
	// A single counts inside and outside the trebles; both parts light up.
	return ring(R.outer, R.trebleIn, middle) + ring(R.trebleOut, R.doubleIn, middle);
}

/** Everything that counts for a number: the whole wedge or bull, or only its double. */
export function whole(segment: number, doubles = false): string {
	if (doubles) return field({ segment, multiplier: 2 })!;
	return segment === 25 ? disc(R.outer) : ring(R.outer, R.doubleOut, angle(segment));
}

/**
 * Where to draw a dart. Only its field is known, so it stands in the middle of it; `nth` (0-2) counts
 * the darts in the same field and keeps them apart. Misses stand in the corner, off the board.
 */
export function spot({ segment, multiplier }: Dart, nth = 0): Point {
	const side = [0, -1, 1][nth % 3];
	if (segment === 0 || multiplier === 0) return { x: -190 + nth * 24, y: 192 };
	if (segment === 25)
		return multiplier === 2 ? at(nth === 0 ? 0 : 6, side * 90) : at(14.5, 45 + side * 120);
	const radius =
		multiplier === 3
			? (R.trebleIn + R.trebleOut) / 2
			: multiplier === 2
				? (R.doubleIn + R.doubleOut) / 2
				: (R.trebleOut + R.doubleIn) / 2;
	return at(radius, angle(segment) + side * 5.5);
}
