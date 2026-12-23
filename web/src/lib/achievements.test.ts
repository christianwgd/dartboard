import { describe, expect, it } from 'vitest';
import {
	ceremony,
	groups,
	levelText,
	nextUp,
	onlyOne,
	plain,
	progress,
	segment,
	tally,
	toneOf,
	type Achievement,
	type Award
} from './achievements.ts';

function make(change: Partial<Achievement> = {}): Achievement {
	return {
		key: 'ton',
		name: 'Ton up',
		glyph: '100',
		group: 'Scoring',
		kind: 'count',
		goals: [1, 10, 100],
		texts: ['one', 'ten', 'hundred'],
		level: 0,
		value: null,
		earned: [],
		matchId: null,
		holders: [],
		...change
	};
}

function award(change: Partial<Award> = {}): Award {
	return {
		playerId: 1,
		displayName: 'Ann',
		avatarUrl: null,
		key: 'ton',
		name: 'Ton up',
		glyph: '100',
		group: 'Scoring',
		text: 'one',
		level: 1,
		levels: 3,
		holders: 2,
		at: '2026-12-01T20:00:00Z',
		matchId: 5,
		...change
	};
}

describe('progress', () => {
	it('counts towards the next level', () => {
		expect(progress(make({ level: 1, value: 4 }))).toEqual({
			share: 0.4,
			text: '4 of 10',
			done: false,
			goal: 'ten'
		});
	});

	it('says nothing about a first try that is still to come', () => {
		expect(progress(make())).toMatchObject({ share: 0, text: '', goal: 'one' });
		expect(progress(make({ goals: [500, 1000], texts: ['a', 'b'] })).text).toBe('0 of 500');
	});

	it('compares the best value, high or low', () => {
		const best = make({ kind: 'best', goals: [30, 60], texts: ['a', 'b'], level: 1, value: 45.67 });
		expect(progress(best)).toMatchObject({ text: 'Best so far 45.6', goal: 'b' });
		expect(progress(best).share).toBeCloseTo(0.761, 3);
		const least = make({ kind: 'least', goals: [30, 24], texts: ['a', 'b'], level: 1, value: 30 });
		expect(progress(least)).toMatchObject({ share: 0.8, text: 'Best so far 30' });
	});

	it('is done after the last level', () => {
		expect(progress(make({ level: 3, value: 1234 }))).toEqual({
			share: 1,
			text: '1,234 so far',
			done: true,
			goal: 'hundred'
		});
		expect(progress(make({ goals: [3], texts: ['all'], level: 1, value: 3 })).text).toBe('');
	});

	it('never rounds up to a goal that was missed', () => {
		expect(plain(59.99)).toBe('59.9');
		expect(plain(60)).toBe('60');
		expect(plain(0.3)).toBe('0.3');
	});
});

describe('lists', () => {
	const near = make({ key: 'near', level: 1, value: 9 });
	const far = make({ key: 'far', level: 1, value: 2 });
	const none = make({ key: 'none' });
	const done = make({ key: 'done', level: 3, value: 200, group: 'Winning' });

	it('finds what is closest and leaves out the finished and the untouched', () => {
		expect(nextUp([far, done, none, near], 3).map((a) => a.key)).toEqual(['near', 'far']);
		expect(nextUp([far, near], 1)).toEqual([near]);
	});

	it('leaves out best values, which do not creep closer', () => {
		expect(nextUp([make({ kind: 'best', value: 0.9 })], 3)).toEqual([]);
	});

	it('groups in the order given and adds up', () => {
		expect(groups([near, done, far]).map((g) => [g.name, g.items.length])).toEqual([
			['Scoring', 2],
			['Winning', 1]
		]);
		expect(tally([near, done, none])).toEqual({ reached: 2, all: 3, levels: 4, allLevels: 9 });
	});

	it('hands out the rarest last', () => {
		const list = ['a', 'b', 'c'].map((key) => award({ key }));
		expect(ceremony(list, 2).map((a) => a.key)).toEqual(['b', 'a']);
	});
});

describe('words and shapes', () => {
	it('names the level', () => {
		expect(levelText({ level: 1, levels: 3 })).toBe('Level 1 of 3');
		expect(levelText({ level: 3, levels: 3 })).toBe('Highest level');
		expect(levelText({ level: 1, levels: 1 })).toBe('');
		expect(onlyOne({ holders: 1 })).toBe(true);
	});

	it('has a colour for groups it does not know', () => {
		expect(toneOf('Finishing')).toBe('green');
		expect(toneOf('Something new')).toBe('dark');
	});

	it('draws a closed segment, and a whole ring for a single level', () => {
		expect(segment(0, 4, 40, 48)).toMatch(/^M.*Z$/);
		expect(segment(0, 1, 40, 48).match(/Z/g)).toHaveLength(2);
		expect(segment(0, 1, 40, 48, 0.5).match(/Z/g)).toHaveLength(1);
		expect(segment(1, 4, 40, 48, 0.5)).not.toBe(segment(1, 4, 40, 48));
	});
});
