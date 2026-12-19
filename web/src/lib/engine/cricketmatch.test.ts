import { describe, expect, it } from 'vitest';
import type { CricketConfig } from './cricket.ts';
import { judgeOf, replay, type Turn } from './match.ts';
import type { Dart } from './x01.ts';

const config: CricketConfig = { scoring: 'standard', legsToWin: 2, setsToWin: null };
const d = (text: string): Dart[] =>
	text.split(' ').map((name) => ({
		segment: name === '-' ? 0 : name === 'DB' ? 25 : Number(name.replace(/^[DT]/, '')),
		multiplier: name === '-' ? 0 : name[0] === 'D' ? 2 : name[0] === 'T' ? 3 : 1
	}));
const turns = (...texts: string[]): Turn[] => texts.map((text) => ({ darts: d(text) }));
const LEG = ['T20 T19 T18', '- - -', 'T17 T16 T15', '- - -', 'DB 25'];

describe('a cricket match', () => {
	it('shows marks, points and marks per round', () => {
		const v = replay(config, 2, turns('T20 T20 1', '20 D19 -'));
		expect(v.seats[0]).toMatchObject({ points: 60, remaining: 60, darts: 3, average: 6 });
		expect(v.seats[0].marks).toEqual([3, 0, 0, 0, 0, 0, 0]);
		expect(v.seats[1].marks).toEqual([1, 2, 0, 0, 0, 0, 0]);
		expect(v.currentSeat).toBe(0);
	});

	it('counts the darts in progress only as live', () => {
		const v = replay(config, 2, turns('T20 - -', '- - -'), { darts: d('20 T19') });
		expect(v.seats[0]).toMatchObject({ remaining: 0, liveRemaining: 20 });
		expect(v.seats[0].marks).toEqual([3, 3, 0, 0, 0, 0, 0]);
		expect(v.turnMarks).toBe(4);
		expect(v.dartsInHand).toBe(1);
		// The leg itself is still the one before this turn.
		expect(v.leg?.marks[0]).toEqual([3, 0, 0, 0, 0, 0, 0]);
	});

	it('moves the points of the others in cutthroat', () => {
		const v = replay({ ...config, scoring: 'cutthroat' }, 3, [], { darts: d('T20 D20') });
		expect(v.seats.map((s) => s.liveRemaining)).toEqual([0, 40, 40]);
		expect(v.seats.map((s) => s.remaining)).toEqual([0, 0, 0]);
	});

	it('plays legs with a rotating start until the match is won', () => {
		const one = replay(config, 2, turns(...LEG));
		expect(one).toMatchObject({ legIndex: 1, legStarter: 1, currentSeat: 1, lastLegWinner: 0 });
		expect(one.seats[0]).toMatchObject({ legs: 1, darts: 0, points: 0 });
		expect(replay(config, 2, turns(...LEG, '- - -')).lastLegWinner).toBeNull();
		const three = replay(config, 2, turns(...LEG, ...LEG, ...LEG));
		expect(three).toMatchObject({ winner: 0, matchFinished: true, legIndex: 2, lastLegWinner: 0 });
		expect(three.seats.map((s) => s.legs)).toEqual([2, 1]);
		expect(() => replay(config, 2, turns(...LEG, ...LEG, ...LEG, '20'))).toThrow();
	});

	it('refuses totals', () => {
		expect(() => replay(config, 2, [{ total: 60 }])).toThrow();
	});

	it('judges a turn from the leg before it', () => {
		const v = replay(config, 2, turns(...LEG.slice(0, 4)), { darts: d('25') });
		expect(judgeOf(v)(d('DB')).isCheckout).toBe(false);
		expect(judgeOf(v)(d('DB 25')).isCheckout).toBe(true);
		expect(() => judgeOf(v)(d('DB 25 20'))).toThrow();
	});
});
