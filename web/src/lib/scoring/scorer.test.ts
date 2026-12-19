import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scorer } from './scorer.svelte.ts';

vi.mock('#lib/api/matches.ts', () => ({
	getMatch: async () => ({ ok: false, status: 0, message: 'offline' })
}));

/** A demo match for `seats` players, kept in memory. */
async function start(seats = 2) {
	const scorer = new Scorer(0, seats);
	await scorer.load();
	return scorer;
}

function throwDarts(scorer: Scorer, ...darts: [number, 'single' | 'double' | 'treble'][]) {
	for (const [segment, modifier] of darts) {
		if (modifier !== 'single') scorer.toggle(modifier);
		scorer.pressNumber(segment);
	}
}

function confirm(scorer: Scorer) {
	vi.advanceTimersByTime(400);
	scorer.next();
}

/** Leaves `left` for seat 0, which is up again, with the others scoring nothing. */
function bringTo(scorer: Scorer, totals: number[]) {
	for (const total of totals) {
		for (const entry of [total, ...Array(scorer.seatCount - 1).fill(0)]) {
			for (const digit of String(entry)) scorer.pressDigit(Number(digit));
			scorer.enterTotal();
		}
	}
}

const T20 = [20, 'treble'] as [number, 'treble'];

describe('confirming a turn', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	it('holds the turn after the third dart until it is confirmed', async () => {
		const s = await start();
		throwDarts(s, [20, 'single'], [5, 'single'], [1, 'single']);
		expect(s.complete).toBe(true);
		expect(s.turns).toHaveLength(0);
		expect(s.view?.currentSeat).toBe(0);
		expect(s.view?.seats[0].liveRemaining).toBe(475);
		confirm(s);
		expect(s.turns).toHaveLength(1);
		expect(s.pending).toEqual([]);
		expect(s.view?.currentSeat).toBe(1);
		expect(s.stats[0].last?.scored).toBe(26);
	});

	it('takes no fourth dart and no early confirmation', async () => {
		const s = await start();
		throwDarts(s, T20, T20, T20);
		s.pressMiss();
		expect(s.pending).toHaveLength(3);
		s.next();
		expect(s.turns).toHaveLength(0);
	});

	it('does nothing before the turn is complete', async () => {
		const s = await start();
		throwDarts(s, T20);
		confirm(s);
		expect(s.turns).toHaveLength(0);
		expect(s.pending).toHaveLength(1);
	});

	it('lets a dart be corrected or taken back first', async () => {
		const s = await start();
		throwDarts(s, T20, T20, [1, 'single']);
		s.selectChip(2);
		throwDarts(s, [20, 'single']);
		expect(s.view?.seats[0].liveRemaining).toBe(361);
		expect(s.complete).toBe(true);
		s.undo();
		expect(s.pending).toHaveLength(2);
		expect(s.complete).toBe(false);
	});

	it('holds a bust, which then scores nothing', async () => {
		const s = await start();
		bringTo(s, [180, 180]);
		throwDarts(s, T20, T20, T20);
		expect(s.flash?.kind).toBe('bust');
		expect(s.view?.seats[0].liveRemaining).toBe(141);
		confirm(s);
		expect(s.flash).toBeNull();
		expect(s.base?.seats[0].remaining).toBe(141);
		expect(s.stats[0].last).toMatchObject({ scored: 0, isBust: true });
	});

	it('holds a checkout and names what comes next', async () => {
		const s = await start();
		bringTo(s, [180, 180]);
		throwDarts(s, T20, [19, 'treble'], [12, 'double']);
		expect(s.complete).toBe(true);
		const last = (s.config?.legsToWin ?? 1) === 1;
		expect(s.nextLabel).toBe(last ? 'Finish match' : 'Next leg');
		confirm(s);
		expect(s.finished).toBe(last);
		if (!last) expect(s.flash?.kind).toBe('leg');
	});

	it('says what is next when playing alone', async () => {
		const s = await start(1);
		throwDarts(s, T20, T20, T20);
		expect(s.nextLabel).toBe('Next turn');
		expect(s.flash?.kind).toBe('max');
	});
});

describe('one-tap entry', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	it('enters any dart directly, whatever modifier was armed before', async () => {
		const s = await start();
		s.setMode('tap');
		s.toggle('double');
		s.pressDart(20, 3);
		s.pressDart(25, 2);
		s.pressDart(5, 1);
		expect(s.pending.map((d) => [d.segment, d.multiplier])).toEqual([
			[20, 3],
			[25, 2],
			[5, 1]
		]);
		expect(s.turnTotal).toBe(115);
		expect(s.complete).toBe(true);
		confirm(s);
		expect(s.view?.seats[0].remaining).toBe(386);
	});

	it('corrects a chosen dart and undoes one at a time', async () => {
		const s = await start();
		s.setMode('tap');
		s.pressDart(20, 3);
		s.pressDart(1, 1);
		s.selectChip(1);
		s.pressDart(19, 3);
		expect(s.turnTotal).toBe(117);
		s.undo();
		expect(s.turnTotal).toBe(60);
	});

	it('remembers the mode, and ignores one it does not know', async () => {
		(await start()).setMode('tap');
		expect((await start()).mode).toBe('tap');
		localStorage.setItem('dartboard.mode.0', 'nonsense');
		expect((await start()).mode).toBe('board');
		localStorage.clear();
	});
});
