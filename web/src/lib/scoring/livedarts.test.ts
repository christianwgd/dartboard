import { expect, it } from 'vitest';
import type { Dart } from '#lib/engine/x01.ts';
import { LiveDarts } from './livedarts.ts';

const T20: Dart = { segment: 20, multiplier: 3 };
const tick = () => new Promise((resolve) => setTimeout(resolve));

it('sends one at a time and skips states that are already old', async () => {
	const sent: string[] = [];
	let answer = () => {};
	const live = new LiveDarts((turn, darts) => {
		sent.push(`${turn}:${darts.length}`);
		return new Promise((resolve) => (answer = resolve));
	});
	live.push(0, [T20]);
	live.push(0, [T20, T20]);
	live.push(0, [T20, T20, T20]);
	expect(sent).toEqual(['0:1']);
	answer();
	await tick();
	expect(sent).toEqual(['0:1', '0:3']);
	answer();
	await tick();
	expect(sent).toHaveLength(2);
});

it('sends an emptied turn after an undo, but nothing for a new turn', async () => {
	const sent: string[] = [];
	const live = new LiveDarts(async (turn, darts) => void sent.push(`${turn}:${darts.length}`));
	live.push(0, []);
	live.push(0, [T20]);
	await tick();
	live.push(0, []);
	await tick();
	live.push(1, []);
	await tick();
	expect(sent).toEqual(['0:1', '0:0']);
});
