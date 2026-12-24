// Computer opponents: they pick a target the way a player would and miss it the way a player does.
// Pure TypeScript, no state. The same throw of the same match always lands in the same place, so
// taking a turn back does not give the computer another try.
import { ORDER } from '#lib/board.ts';
import { atcTarget, isAtc, type AtcConfig } from './atc.ts';
import { suggest } from './checkout.ts';
import { CLOSED, FIELDS, isCricket, type LegState, type Scoring } from './cricket.ts';
import type { MatchView } from './match.ts';
import { dart, isIn, type Dart, type X01Config } from './x01.ts';

/**
 * How well a computer throws, measured over many simulated legs: the three-dart average in 501 with
 * double out, how far darts land from the target (standard deviation in millimetres), and the marks
 * per round in Cricket.
 */
const SKILL: readonly (readonly [average: number, spread: number, marks: number])[] = [
	[10, 73, 0.38],
	[15, 55, 0.54],
	[20, 44, 0.71],
	[25, 35.5, 0.9],
	[30, 29, 1.16],
	[35, 24.4, 1.4],
	[45, 18.6, 1.9],
	[60, 13.4, 2.7],
	[75, 10.4, 3.4],
	[95, 7.1, 4.4],
	[120, 4.5, 5.7]
];

export const MIN_AVERAGE = SKILL[0][0];
export const MAX_AVERAGE = SKILL[SKILL.length - 1][0];

/** Column 1 (spread) or 2 (marks) of SKILL for any average, in a straight line between the rows. */
function skill(average: number, column: 1 | 2): number {
	const wanted = Math.min(MAX_AVERAGE, Math.max(MIN_AVERAGE, average));
	const i = Math.max(
		1,
		SKILL.findIndex(([a]) => a >= wanted)
	);
	const [low, high] = [SKILL[i - 1], SKILL[i]];
	return low[column] + ((high[column] - low[column]) * (wanted - low[0])) / (high[0] - low[0]);
}

/** Marks per round in Cricket for a computer with this average. */
export function marksFor(average: number): string {
	return skill(average, 2).toFixed(1);
}

/** Radii of a real board in millimetres; the drawn one has wider rings. */
const MM = {
	bull: 6.35,
	outer: 15.9,
	trebleIn: 99,
	trebleOut: 107,
	doubleIn: 162,
	doubleOut: 170
} as const;

const BULL = dart(25, 2);

/** The middle of a field in millimetres, x to the right and y up. Singles are the wide outer part. */
function middle({ segment, multiplier }: Dart): [number, number] {
	if (segment === 25) return [0, 0];
	const radius =
		multiplier === 3
			? (MM.trebleIn + MM.trebleOut) / 2
			: multiplier === 2
				? (MM.doubleIn + MM.doubleOut) / 2
				: (MM.trebleOut + MM.doubleIn) / 2;
	const angle = (ORDER.indexOf(segment as (typeof ORDER)[number]) * Math.PI) / 10;
	return [radius * Math.sin(angle), radius * Math.cos(angle)];
}

/** The field at a point of the board. */
export function fieldAt(x: number, y: number): Dart {
	const radius = Math.hypot(x, y);
	if (radius <= MM.bull) return BULL;
	if (radius <= MM.outer) return dart(25, 1);
	if (radius > MM.doubleOut) return dart(0, 0);
	const wedge = Math.round((Math.atan2(x, y) * 10) / Math.PI);
	const segment = ORDER[(wedge + 20) % 20];
	if (radius >= MM.doubleIn) return dart(segment, 2);
	return dart(segment, radius >= MM.trebleIn && radius <= MM.trebleOut ? 3 : 1);
}

/** Two random numbers from 0 to 1 that depend only on the seeds. */
function noise(...seeds: number[]): [number, number] {
	let h = 0x9e3779b9;
	const mix = () => {
		h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
		h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
		h ^= h >>> 16;
		return h >>> 0;
	};
	for (const seed of seeds) {
		h ^= seed;
		mix();
		h = (h + 0x9e3779b9) | 0;
	}
	return [mix() / 2 ** 32, mix() / 2 ** 32];
}

/** Where a dart thrown at `target` lands. */
export function land(target: Dart, average: number, seeds: readonly number[]): Dart {
	const spread = skill(average, 1);
	const [a, b] = noise(...seeds);
	const off = spread * Math.sqrt(-2 * Math.log(1 - a));
	const [x, y] = middle(target);
	return fieldAt(x + off * Math.cos(2 * Math.PI * b), y + off * Math.sin(2 * Math.PI * b));
}

function x01Target(config: X01Config, left: number, darts: number): Dart {
	if (!isIn(config, left)) return dart(20, 2);
	if (config.outRule !== 'straight') {
		return suggest(left, darts, config.outRule)?.route[0] ?? dart(20, 3);
	}
	// Any dart may finish: the widest field that does.
	if (left <= 20) return dart(left, 1);
	if (left === 25 || left === 50) return dart(25, left / 25);
	if (left <= 40) return left % 2 === 0 ? dart(left / 2, 2) : dart(left - 20, 1);
	if (left <= 60) return left % 3 === 0 ? dart(left / 3, 3) : dart(20, 1);
	return dart(20, 3);
}

function cricketTarget(
	scoring: Scoring,
	leg: Pick<LegState, 'marks' | 'points'>,
	seat: number
): Dart {
	const mine = leg.marks[seat];
	const others = leg.points.filter((_, s) => s !== seat);
	const points = leg.points[seat];
	const behind =
		scoring === 'none' || others.length === 0
			? false
			: scoring === 'cutthroat'
				? points > Math.min(...others)
				: points < Math.max(...others);
	const at = (i: number) => (FIELDS[i] === 25 ? BULL : dart(FIELDS[i], 3));
	const pays = FIELDS.findIndex(
		(_, i) => mine[i] >= CLOSED && leg.marks.some((row, s) => s !== seat && row[i] < CLOSED)
	);
	const open = mine.findIndex((marks) => marks < CLOSED);
	if (pays >= 0 && (behind || open < 0)) return at(pays);
	return at(open < 0 ? 0 : open);
}

function atcAim(config: AtcConfig, left: number): Dart {
	const number = atcTarget(config, left) ?? 25;
	if (number === 25) return BULL;
	if (config.advance === 'doubles') return dart(number, 2);
	// A multiplier only helps while there are numbers left to skip.
	if (config.advance === 'multiplier') return dart(number, Math.min(3, 21 - number));
	return dart(number, 1);
}

/** What the player who is up throws at next. */
export function targetOf(view: MatchView): Dart {
	const { config, currentSeat: seat, dartsInHand, seats } = view;
	const left = seats[seat].liveRemaining;
	if (isCricket(config)) {
		const leg = { marks: seats.map((s) => s.marks!), points: seats.map((s) => s.liveRemaining) };
		return cricketTarget(config.scoring, leg, seat);
	}
	if (isAtc(config)) return atcAim(config, left);
	return x01Target(config, left, dartsInHand);
}

/** The next dart of the computer that is up in `view`. */
export function throwDart(view: MatchView, average: number, matchId: number): Dart {
	return land(targetOf(view), average, [matchId, view.turnCount, view.pending.length]);
}
