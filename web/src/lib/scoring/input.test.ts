import { describe, expect, it } from 'vitest';
import { applyTurn, dart, makeConfig, type Dart } from '#lib/engine/x01.ts';
import {
	checkTotal,
	dartFor,
	enterDart,
	MISS,
	pressBackspace,
	pressDigit,
	toggleModifier
} from './input.ts';

const config = makeConfig({ start: 501, outRule: 'double' });
const judge = (remaining: number) => (darts: readonly Dart[]) =>
	applyTurn(remaining, config, { darts });

describe('modifiers', () => {
	it.each([
		['single', 'double', 'double'],
		['double', 'double', 'single'],
		['double', 'treble', 'treble'],
		['treble', 'treble', 'single']
	] as const)('%s + %s -> %s', (current, pressed, expected) => {
		expect(toggleModifier(current, pressed)).toBe(expected);
	});

	it.each([
		[20, 'single', dart(20, 1)],
		[20, 'double', dart(20, 2)],
		[19, 'treble', dart(19, 3)],
		[25, 'single', dart(25, 1)],
		[25, 'double', dart(25, 2)],
		[25, 'treble', null],
		[21, 'single', null],
		[0, 'single', null]
	] as const)('number %i with %s', (segment, modifier, expected) => {
		expect(dartFor(segment, modifier)).toEqual(expected);
	});
});

describe('enterDart', () => {
	it('appends while darts remain', () => {
		expect(enterDart([dart(20, 3)], dart(5, 1), judge(501))).toEqual({
			darts: [dart(20, 3), dart(5, 1)],
			ended: null
		});
	});

	it('ends the turn on the third dart', () => {
		const r = enterDart([dart(20, 1), dart(20, 1)], dart(20, 1), judge(501));
		expect(r.ended).toBe('darts');
		expect(r.darts).toHaveLength(3);
	});

	it('ends the turn on a bust and a checkout', () => {
		expect(enterDart([dart(20, 3)], dart(20, 3), judge(100)).ended).toBe('bust');
		expect(enterDart([dart(20, 3)], dart(20, 2), judge(100)).ended).toBe('checkout');
		expect(enterDart([], MISS, judge(40))).toEqual({ darts: [MISS], ended: null });
	});

	it('replaces the dart being corrected', () => {
		const r = enterDart([dart(20, 3), dart(1, 1)], dart(5, 1), judge(501), 0);
		expect(r).toEqual({ darts: [dart(5, 1), dart(1, 1)], ended: null });
	});

	it('drops darts that cannot have been thrown after a corrected dart ends the turn', () => {
		// 60 left: T20 then 5 is fine, but correcting the first dart to T20 x... makes 20 + 20 + 20 a checkout? no.
		// 40 left: corrected first dart D20 finishes, so the second dart is dropped.
		const r = enterDart([dart(20, 1), dart(5, 1)], dart(20, 2), judge(40), 0);
		expect(r).toEqual({ darts: [dart(20, 2)], ended: 'checkout' });
	});

	it('a correction that causes a bust ends the turn there', () => {
		const r = enterDart([dart(1, 1), dart(1, 1)], dart(20, 3), judge(50), 0);
		expect(r.ended).toBe('bust');
		expect(r.darts).toEqual([dart(20, 3)]);
	});

	it('appends when the corrected index is out of range', () => {
		expect(enterDart([dart(1, 1)], dart(2, 1), judge(501), 5).darts).toHaveLength(2);
	});
});

describe('total pad', () => {
	it('types up to three digits and removes the last', () => {
		let text = '';
		for (const d of [1, 4, 0, 5]) text = pressDigit(text, d);
		expect(text).toBe('140');
		expect(pressBackspace(text)).toBe('14');
		expect(pressBackspace('')).toBe('');
	});

	it('does not stack leading zeros', () => {
		expect(pressDigit('0', 0)).toBe('0');
		expect(pressDigit('0', 7)).toBe('7');
	});

	it.each([
		['', false, null],
		['0', true, null],
		['180', true, null],
		['181', false, '180 is the most in one turn'],
		['999', false, '180 is the most in one turn'],
		['179', false, '179 cannot be scored with three darts'],
		['163', false, '163 cannot be scored with three darts']
	] as const)('"%s" ok=%s', (text, ok, message) => {
		const r = checkTotal(text, 501, config);
		expect(r.ok).toBe(ok);
		if (!r.ok) expect(r.message).toBe(message);
	});

	it('flags busts and checkouts', () => {
		expect(checkTotal('100', 60, config)).toEqual({
			ok: true,
			total: 100,
			bust: true,
			checkout: false
		});
		expect(checkTotal('60', 60, config)).toEqual({
			ok: true,
			total: 60,
			bust: false,
			checkout: true
		});
		// Leaving 1 on a double-out game is a bust.
		expect(checkTotal('59', 60, config)).toMatchObject({ ok: true, bust: true });
	});
});
