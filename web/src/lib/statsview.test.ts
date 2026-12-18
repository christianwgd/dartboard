import { describe, expect, it } from 'vitest';
import {
	axisDates,
	chartData,
	fmtAvg,
	fmtCount,
	fmtPct,
	namesList,
	parsePeriod,
	periodFrom,
	rollingMean,
	winRate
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
