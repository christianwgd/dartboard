// One training game on the device: it takes the darts, keeps them over a reload and hands the finished
// game to the outbox. Nothing here waits for the server.
import { suggest } from '#lib/engine/checkout.ts';
import {
	drawFinishes,
	progress,
	variantOf,
	type Drill,
	type Progress,
	type Round
} from '#lib/engine/training.ts';
import type { Dart } from '#lib/engine/x01.ts';
import {
	dartFor,
	MISS,
	toggleModifier,
	type Modifier,
	type NumberInput
} from '#lib/scoring/input.ts';
import { outbox, type Result } from './outbox.svelte.ts';
import { now, saveRun, type SavedRun, type Trainee } from './saved.ts';

export function newRun(player: Trainee, drill: Drill, best: number | null): SavedRun {
	return { id: crypto.randomUUID(), player, drill, darts: [], best, finishedAt: null };
}

/** The same game once more, with other finishes. */
export function again(run: SavedRun, score: number): SavedRun {
	const { drill } = run;
	return newRun(
		run.player,
		drill.name === 'checkout' ? { ...drill, finishes: drawFinishes(drill.level) } : drill,
		Math.max(score, run.best ?? 0)
	);
}

export function resultOf({ player, drill, darts, finishedAt }: SavedRun): Result {
	return {
		playerId: player.id,
		drill: drill.name,
		level: drill.name === 'checkout' ? drill.level : null,
		finishes: drill.name === 'checkout' ? [...drill.finishes] : [],
		target: drill.name === 'number' ? drill.target : null,
		ring: drill.name === 'number' ? drill.ring : 'any',
		darts,
		finishedAt: finishedAt ?? now()
	};
}

export class Run implements NumberInput {
	saved: SavedRun = $state.raw(null!);
	modifier = $state<Modifier>('single');
	state: Progress = $derived.by(() => progress(this.saved.drill, this.saved.darts));
	round: Round = $derived.by(() => this.state.rounds[this.state.rounds.length - 1]);
	/** The round before the open one. */
	last: Round | null = $derived.by(() => this.state.rounds[this.state.rounds.length - 2] ?? null);
	undoable = $derived.by(() => this.saved.darts.length > 0);
	variant = $derived.by(() => variantOf(this.saved.drill));

	constructor(saved: SavedRun) {
		this.saved = saved;
	}

	/** The way to finish what is left. */
	get route(): readonly Dart[] | null {
		const { left, done } = this.state;
		if (left === null || done) return null;
		const inHand = 3 - this.round.darts.length;
		const way = suggest(left, inHand, 'double', this.saved.player.favouriteDouble);
		return way?.kind === 'finish' ? way.route : null;
	}

	throw(dart: Dart): void {
		if (this.state.done) return;
		this.modifier = 'single';
		this.#keep({ ...this.saved, darts: [...this.saved.darts, dart] });
		if (!this.state.done) return;
		this.#keep({ ...this.saved, finishedAt: now() });
		void outbox.put(this.saved.id, resultOf(this.saved));
	}

	pressNumber(segment: number): void {
		const dart = dartFor(segment, this.modifier);
		if (dart) this.throw(dart);
	}

	pressMiss(): void {
		this.throw(MISS);
	}

	toggle(pressed: 'double' | 'treble'): void {
		this.modifier = toggleModifier(this.modifier, pressed);
	}

	undo(): void {
		if (this.modifier !== 'single') {
			this.modifier = 'single';
			return;
		}
		if (!this.undoable) return;
		if (this.state.done) void outbox.put(this.saved.id, null);
		this.#keep({ ...this.saved, darts: this.saved.darts.slice(0, -1), finishedAt: null });
	}

	#keep(saved: SavedRun): void {
		this.saved = saved;
		saveRun(saved);
	}
}
