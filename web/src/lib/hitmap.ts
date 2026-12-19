/** Turns how often a player hit each field into what the hit map shows. */
import type { components } from './api/schema.d.ts';
import { dartLabel } from './engine/checkout.ts';

export type FieldHits = components['schemas']['FieldHitsOut'];

export interface Spot extends FieldHits {
	label: string;
	/** Of all darts, in percent. */
	share: number;
	/** 0 (never hit) to 1 (hit most). */
	heat: number;
}

export interface HitMap {
	total: number;
	/** Fields on the board, most hit first. */
	spots: Spot[];
	kinds: { label: string; share: number }[];
}

export function hitMap(hits: readonly FieldHits[]): HitMap {
	const total = hits.reduce((sum, h) => sum + h.n, 0);
	const share = (n: number) => (total > 0 ? (100 * n) / total : 0);
	const count = (test: (h: FieldHits) => boolean) =>
		share(hits.filter(test).reduce((sum, h) => sum + h.n, 0));
	const onBoard = hits.filter((h) => h.segment > 0).sort((a, b) => b.n - a.n);
	const most = onBoard[0]?.n ?? 0;
	return {
		total,
		// The root keeps rarely hit fields visible next to a favourite that gets most of the darts.
		spots: onBoard.map((h) => ({
			...h,
			label: dartLabel(h),
			share: share(h.n),
			heat: Math.sqrt(h.n / most)
		})),
		kinds: [
			{ label: 'Trebles', share: count((h) => h.multiplier === 3) },
			{ label: 'Doubles', share: count((h) => h.multiplier === 2 && h.segment !== 25) },
			{ label: 'Bulls', share: count((h) => h.segment === 25) },
			{ label: 'Misses', share: count((h) => h.segment === 0) }
		]
	};
}

/** Whole percents, but never 0% for something that happened. */
export function fmtShare(share: number): string {
	if (share > 0 && share < 1) return '<1%';
	return `${Math.round(share)}%`;
}
