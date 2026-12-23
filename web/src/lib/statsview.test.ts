import { describe, expect, it } from 'vitest';
import {
	atcSheet,
	axisDates,
	chartData,
	cricketSheet,
	fmtAvg,
	fmtCount,
	fmtMpr,
	fmtPct,
	METRICS,
	namesList,
	parseGame,
	parsePeriod,
	periodFrom,
	rollingMean,
	winRate,
	x01Sheet
} from './statsview.ts';

describe('formatting', () => {
	it.each([
		[60.6, '60.6'],
		[100, '100.0'],
		[null, '\u2013'],
		[undefined, '\u2013']
	])('fmtAvg %s', (value, expected) => expect(fmtAvg(value)).toBe(expected));

	it.each([
		[50, '50%'],
		[33.3, '33.3%'],
		[0, '0%'],
		[null, '\u2013']
	])('fmtPct %s', (value, expected) => expect(fmtPct(value)).toBe(expected));

	it('fmtCount', () => {
		expect(fmtCount(0)).toBe('0');
		expect(fmtCount(null)).toBe('\u2013');
	});

	it.each([
		[0, 0, null],
		[1, 3, 33],
		[2, 3, 67],
		[3, 3, 100]
	])('winRate %s of %s', (won, played, expected) => expect(winRate(won, played)).toBe(expected));
});

describe('periods', () => {
	const now = new Date(2026, 11, 18, 12);
	it('has no bound for all time', () => expect(periodFrom('all', now)).toBeUndefined());
	it('starts this year on 1 January', () => {
		expect(new Date(periodFrom('year', now)!).getTime()).toBe(new Date(2026, 0, 1).getTime());
	});
	it('goes back 90 days', () => {
		const from = new Date(periodFrom('90d', now)!).getTime();
		expect(Math.round((now.getTime() - from) / 86_400_000)).toBe(90);
	});
	it.each([
		['year', 'year'],
		['90d', '90d'],
		['all', 'all'],
		['x', 'all'],
		[null, 'all']
	])('parsePeriod %s', (raw, expected) => expect(parsePeriod(raw)).toBe(expected));
});

describe('rollingMean', () => {
	it('averages a trailing window', () => {
		expect(rollingMean([10, 20, 30, 40], 2)).toEqual([10, 15, 25, 35]);
	});
	it('is shorter at the start', () => {
		expect(rollingMean([6, 0, 3], 5)).toEqual([6, 3, 3]);
	});
	it('handles nothing', () => expect(rollingMean([], 3)).toEqual([]));
});

describe('chartData', () => {
	it('turns points into seconds and a smooth line', () => {
		const data = chartData(
			[
				{ t: '2026-01-01T00:00:00Z', value: 40, n: 1 },
				{ t: 'broken', value: 99, n: 1 },
				{ t: '2026-01-02T00:00:00Z', value: 60, n: 2 }
			],
			2
		);
		expect(data.xs).toEqual([1767225600, 1767312000]);
		expect(data.ys).toEqual([40, 60]);
		expect(data.smooth).toEqual([40, 50]);
	});
});

describe('namesList', () => {
	const names = new Map([
		[1, 'Ann'],
		[2, 'Ben'],
		[3, 'Cy']
	]);
	it.each([
		[[], ''],
		[[1], 'Ann'],
		[[1, 2], 'Ann and Ben'],
		[[1, 2, 3], 'Ann, Ben and Cy'],
		[[1, 9], 'Ann']
	])('%j', (ids, expected) => expect(namesList(ids, names)).toBe(expected));
});

describe('axisDates', () => {
	const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime() / 1000;

	it('writes day and month', () => {
		expect(axisDates([at(2026, 10, 29), at(2026, 11, 3)], 4 * 86_400)).toEqual(['29 Nov', '3 Dec']);
	});
	it('writes month and year for ticks that are months apart', () => {
		expect(axisDates([at(2025, 11, 1), at(2026, 0, 1)], 30 * 86_400)).toEqual([
			'Dec 2025',
			'Jan 2026'
		]);
	});
	it('does not repeat a day', () => {
		expect(axisDates([at(2026, 11, 3, 6), at(2026, 11, 3, 18)], 43_200)).toEqual(['3 Dec', '']);
	});
});

describe('the sheet of a game', () => {
	const base = {
		playerId: 1,
		matchesPlayed: 4,
		matchesWon: 3,
		legsPlayed: 9,
		legsWon: 6,
		darts: 200,
		recent: []
	};
	const value = (figures: { label: string; value: string }[], label: string) =>
		figures.find((f) => f.label === label)?.value;

	it('shows marks per round with two decimals in Cricket', () => {
		const sheet = cricketSheet({
			...base,
			mpr: 2.5,
			bestLeg: null,
			bestTurn: 9,
			count9: 1,
			count5: 7,
			marks: 166
		});
		expect(value(sheet.headline, 'Marks per round')).toBe('2.50');
		expect(value(sheet.headline, 'Best leg')).toBe('\u2013');
		expect(value(sheet.headline, 'Win rate')).toBe('75%');
		expect(value(sheet.detail, 'Legs won')).toBe('6 of 9');
		expect(sheet.average(3)).toBe('3.00');
	});

	it('says what a missing checkout percentage needs', () => {
		const sheet = x01Sheet({
			...base,
			avg: 60.62,
			first9Avg: 70,
			checkoutPct: null,
			highestCheckout: null,
			bestLeg: 15,
			count180: 0,
			count140: 1,
			count100: 2,
			highestTurn: 140,
			busts: 3,
			scoreOnlyLegs: 2
		});
		expect(sheet.headline[2]).toEqual({
			label: 'Checkout',
			value: '\u2013',
			hint: 'needs dart-by-dart entry'
		});
		expect(value(sheet.detail, 'Best leg')).toBe('15 darts');
		expect(sheet.average(60.62)).toBe('60.6');
	});

	it('shows hit rates in Around the Clock', () => {
		const numbers = [{ number: 1, darts: 4, hits: 2 }];
		const sheet = atcSheet({
			...base,
			hitRate: 43.5,
			bestLeg: 48,
			bestTurn: 9,
			perfectTurns: 2,
			hits: 87,
			numbers
		});
		expect(sheet.headline.map((f) => f.value)).toEqual(['43.5%', '+9', '48', '75%']);
		expect(sheet.numbers).toEqual(numbers);
		expect(sheet.average(50)).toBe('50%');
	});

	it('knows the games of the address, and X01 otherwise', () => {
		expect(parseGame('cricket')).toBe('cricket');
		expect(parseGame('chess')).toBe('x01');
		expect(METRICS.cricket[0].value).toBe('mpr');
		expect(fmtMpr(null)).toBe('\u2013');
	});
});
