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

describe('cricket', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	async function cricket(seats = 2, scoring: 'standard' | 'cutthroat' | 'none' = 'standard') {
		const s = new Scorer(0, seats, scoring);
		await s.load();
		return s;
	}
	const turn = (s: Scorer, ...darts: [number, number][]) => {
		for (const [segment, multiplier] of darts) {
			if (segment === 0) s.pressMiss();
			else s.pressDart(segment, multiplier);
		}
		confirm(s);
	};
	const miss: [number, number][] = [
		[0, 0],
		[0, 0],
		[0, 0]
	];
	function winLeg(s: Scorer) {
		turn(s, [20, 3], [19, 3], [18, 3]);
		turn(s, ...miss);
		turn(s, [17, 3], [16, 3], [15, 3]);
		turn(s, ...miss);
		s.pressDart(25, 2);
		s.pressDart(25, 1);
	}

	it('plays a match to the end and back again', async () => {
		const s = await cricket();
		winLeg(s);
		expect(s.complete).toBe(true);
		expect(s.nextLabel).toBe('Next leg');
		confirm(s);
		expect(s.flash).toEqual({ kind: 'leg', seat: 0, checkout: null });
		winLeg(s);
		confirm(s);
		winLeg(s);
		expect(s.nextLabel).toBe('Finish match');
		confirm(s);
		expect(s.finished).toBe(true);
		expect(s.stats.map((x) => x.legsWon)).toEqual([2, 1]);
		expect(s.stats[0].highestTurn).toBe(9);
		while (s.undoable) s.undo();
		expect(s.turns).toHaveLength(0);
		expect(s.view?.seats[0].marks).toEqual([0, 0, 0, 0, 0, 0, 0]);
	});

	it('celebrates nine marks and counts them as the turn', async () => {
		const s = await cricket();
		s.pressDart(20, 3);
		s.pressDart(20, 3);
		expect(s.turnTotal).toBe(6);
		expect(s.suggestion).toBeNull();
		s.pressDart(20, 3);
		expect(s.turnTotal).toBe(9);
		expect(s.flash).toEqual({ kind: 'max', seat: 0 });
	});

	it('corrects a dart and takes back points given to others', async () => {
		const s = await cricket(3, 'cutthroat');
		s.pressDart(20, 3);
		s.pressDart(20, 3);
		expect(s.view?.seats.map((x) => x.liveRemaining)).toEqual([0, 60, 60]);
		s.selectChip(1);
		s.pressDart(20, 1);
		expect(s.view?.seats.map((x) => x.liveRemaining)).toEqual([0, 20, 20]);
		s.undo();
		expect(s.view?.seats.map((x) => x.liveRemaining)).toEqual([0, 0, 0]);
	});
});
