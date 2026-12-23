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

/** One field with the share of each player's darts that went there. */
export interface Pair {
	label: string;
	a: number;
	b: number;
}

export interface Comparison {
	a: HitMap;
	b: HitMap;
	/** The fields either of them hits most, by the higher share. */
	top: Pair[];
	kinds: Pair[];
}

/**
 * Two hit maps on one scale: the same colour means the same share of a player's darts, however many
 * darts each of them threw.
 */
export function compareHits(
	hitsA: readonly FieldHits[],
	hitsB: readonly FieldHits[],
	count = 6
): Comparison {
	const [a, b] = [hitMap(hitsA), hitMap(hitsB)];
	const most = Math.max(a.spots[0]?.share ?? 0, b.spots[0]?.share ?? 0);
	const scaled = (map: HitMap): HitMap => ({
		...map,
		spots: map.spots.map((s) => ({ ...s, heat: Math.sqrt(s.share / most) }))
	});
	const pairs = new Map<string, Pair>();
	for (const s of a.spots) pairs.set(s.label, { label: s.label, a: s.share, b: 0 });
	for (const s of b.spots) {
		pairs.set(s.label, { label: s.label, a: pairs.get(s.label)?.a ?? 0, b: s.share });
	}
	return {
		a: scaled(a),
		b: scaled(b),
		top: [...pairs.values()]
			.sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b))
			.slice(0, count),
		kinds: a.kinds.map((k, i) => ({ label: k.label, a: k.share, b: b.kinds[i].share }))
	};
}

/** Whole percents, but never 0% for something that happened. */
export function fmtShare(share: number): string {
	if (share > 0 && share < 1) return '<1%';
	return `${Math.round(share)}%`;
}
