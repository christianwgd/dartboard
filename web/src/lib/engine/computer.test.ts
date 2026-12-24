import { describe, expect, it } from 'vitest';
import { fieldAt, land, marksFor, targetOf, throwDart } from './computer.ts';
import { dartLabel } from './checkout.ts';
import { addDart, replay, type GameConfig, type Turn } from './match.ts';
import { dart, makeConfig, type Dart } from './x01.ts';

const LENGTH = { legsToWin: 1, setsToWin: null };
const X01 = makeConfig();
const AVERAGES = [10, 25, 35, 52, 75, 95, 120];
const T = (n: number) => dart(n, 3);

function aim(config: GameConfig, turns: Dart[][], pending: Dart[] = [], seats = 2) {
	return dartLabel(
		targetOf(
			replay(
				config,
				seats,
				turns.map((darts) => ({ darts })),
				{ darts: pending }
			)
		)
	);
}

/** One leg alone at the board: how many darts it took and the marks. */
function leg(config: GameConfig, level: number, id: number) {
	const turns: Turn[] = [];
	let darts = 0;
	let marks = 0;
	while (turns.length < 400) {
		let view = replay(config, 1, turns);
		for (;;) {
			const { pending, ended } = addDart(view, throwDart(view, level, id));
			darts++;
			view = replay(config, 1, turns, pending);
			if (!ended) continue;
			marks += view.turnMarks;
			turns.push({ darts: pending.darts });
			if (ended === 'checkout') return { darts, marks };
			break;
		}
	}
	throw new Error('the leg never ended');
}

function many(config: GameConfig, level: number, legs = 120) {
	let darts = 0;
	let marks = 0;
	for (let id = 1; id <= legs; id++) {
		const one = leg(config, level, id);
		darts += one.darts;
		marks += one.marks;
	}
	return { darts: darts / legs, mpr: (3 * marks) / darts };
}

describe('the board', () => {
	it('knows every field', () => {
		const label = (x: number, y: number) => dartLabel(fieldAt(x, y));
		expect(label(0, 0)).toBe('Bull');
		expect(label(10, 0)).toBe('25');
		expect(label(0, 103)).toBe('T20');
		expect(label(0, 166)).toBe('D20');
		expect(label(0, 130)).toBe('20');
		expect(label(0, 171)).toBe('Miss');
		expect(label(103, 0)).toBe('T6');
		expect(label(0, -103)).toBe('T3');
		expect(label(-103, 0)).toBe('T11');
	});
});

describe('throwing', () => {
	it('lands in the same place when the same dart is thrown again', () => {
		for (let i = 0; i < 20; i++)
			expect(land(T(20), 45, [7, i, 1])).toEqual(land(T(20), 45, [7, i, 1]));
	});

	it('hits more often the higher the average', () => {
		const hits = AVERAGES.map((average) => {
			let n = 0;
			for (let i = 0; i < 4000; i++) if (land(T(20), average, [i, 0, 0]).multiplier === 3) n++;
			return n;
		});
		expect([...hits].sort((a, b) => a - b)).toEqual(hits);
	});

	it('reaches the averages it promises', () => {
		for (const wanted of AVERAGES) {
			const average = 1503 / many(X01, wanted).darts;
			expect(Math.abs(average / wanted - 1), `${wanted}: ${average}`).toBeLessThan(0.1);
			const { mpr } = many({ scoring: 'none', ...LENGTH }, wanted);
			const marks = Number(marksFor(wanted));
			expect(Math.abs(mpr - marks), `${marks}: ${mpr}`).toBeLessThan(0.1 * marks + 0.05);
		}
	});

	it('finishes every game at every strength', () => {
		const games: GameConfig[] = [
			makeConfig({ outRule: 'straight' }),
			makeConfig({ outRule: 'master', inRule: 'double' }),
			{ scoring: 'standard', ...LENGTH },
			{ scoring: 'cutthroat', ...LENGTH },
			{ advance: 'one', bull: true, ...LENGTH },
			{ advance: 'multiplier', bull: false, ...LENGTH },
			{ advance: 'doubles', bull: true, ...LENGTH }
		];
		for (const game of games) {
			for (const level of [25, 95]) expect(many(game, level, 10).darts).toBeGreaterThan(5);
		}
	});
});

describe('aiming', () => {
	it('scores on the treble 20 and follows the checkout routes', () => {
		expect(aim(X01, [])).toBe('T20');
		expect(aim(makeConfig({ start: 170 }), [], [], 1)).toBe('T20');
		expect(aim(makeConfig({ start: 40 }), [], [], 1)).toBe('D20');
		expect(aim(makeConfig({ start: 65 }), [], [], 1)).toBe('25');
	});

	it('opens on a double when it has to', () => {
		expect(aim(makeConfig({ inRule: 'double' }), [])).toBe('D20');
	});

	it('takes the widest field with straight out', () => {
		const out = (start: number) => aim(makeConfig({ start, outRule: 'straight' }), [], [], 1);
		expect([out(17), out(32), out(33), out(50), out(57), out(59)]).toEqual([
			'17',
			'D16',
			'13',
			'Bull',
			'T19',
			'20'
		]);
	});

	it('closes from the top in Cricket, and scores when behind', () => {
		const standard: GameConfig = { scoring: 'standard', ...LENGTH };
		expect(aim(standard, [])).toBe('T20');
		expect(aim(standard, [], [T(20)])).toBe('T19');
		// Seat 1 closed 19 and scored 57: seat 0 has only 20 closed and uses it.
		const behind = [[T(20)], [T(19), T(19)]];
		expect(aim(standard, behind)).toBe('T20');
		expect(aim({ scoring: 'none', ...LENGTH }, behind)).toBe('T19');
		expect(aim({ scoring: 'cutthroat', ...LENGTH }, behind)).toBe('T20');
	});

	it('goes round the clock by the rules', () => {
		const clock = (advance: 'one' | 'multiplier' | 'doubles', darts: Dart[] = []) =>
			aim({ advance, bull: true, ...LENGTH }, [], darts, 1);
		expect(clock('one')).toBe('1');
		expect(clock('multiplier')).toBe('T1');
		expect(clock('doubles', [dart(1, 2)])).toBe('D2');
	});
});
