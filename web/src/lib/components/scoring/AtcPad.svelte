<script lang="ts">
	import { atcTarget, isAtc } from '#lib/engine/atc.ts';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();

	let config = $derived(scorer.config && isAtc(scorer.config) ? scorer.config : null);
	// The keys always show the number to hit with the next dart. After the last one they keep it.
	let left = $derived(scorer.view ? scorer.view.seats[scorer.view.currentSeat].liveRemaining : 1);
	let number = $derived((config && atcTarget(config, Math.max(1, left))) ?? 1);
	let bull = $derived(number === 25);

	interface Hit {
		multiplier: number;
		text: string;
		label: string;
		kind: 'num' | 'double' | 'treble';
	}

	let hits = $derived.by<Hit[]>(() => {
		const single: Hit = {
			multiplier: 1,
			text: bull ? '25' : `${number}`,
			label: bull ? 'Twenty-five' : `Single ${number}`,
			kind: 'num'
		};
		const double: Hit = {
			multiplier: 2,
			text: bull ? 'Bull' : `D${number}`,
			label: bull ? 'Double bull' : `Double ${number}`,
			kind: 'double'
		};
		const treble: Hit = {
			multiplier: 3,
			text: `T${number}`,
			label: `Treble ${number}`,
			kind: 'treble'
		};
		if (config?.advance === 'doubles') return [{ ...double, text: `Hit ${double.text}` }];
		if (config?.advance === 'multiplier') return bull ? [single, double] : [single, double, treble];
		return [
			{
				...single,
				text: `Hit ${bull ? 'bull' : number}`,
				label: `Hit ${bull ? 'the bull' : number}`
			}
		];
	});
</script>

<div class="pad" role="group" aria-label="Around the Clock keypad">
	<div class="hits" class:one={hits.length === 1}>
		{#each hits as hit (hit.multiplier)}
			<Key
				onpress={() => scorer.pressDart(number, hit.multiplier)}
				kind={hit.kind}
				label={hit.label}
			>
				{hit.text}
			</Key>
		{/each}
	</div>
	<div class="rest">
		<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
			<UndoIcon />Undo
		</Key>
		<div class="miss"><Key onpress={() => scorer.pressMiss()} label="Miss">Miss</Key></div>
	</div>
</div>

<style>
	.pad {
		display: grid;
		grid-template-rows: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--gap);
		height: 100%;
		max-width: 860px;
		margin: 0 auto;
	}

	.hits {
		--key-fs: clamp(1.75rem, min(calc(var(--vh) * 7), calc(var(--pad-now) / 8)), 5rem);
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: var(--gap);
	}

	.hits.one {
		--key-fs: clamp(2rem, min(calc(var(--vh) * 8), calc(var(--pad-now) / 6)), 6rem);
	}

	.rest {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: var(--gap);
	}

	.miss {
		--key-fs: clamp(1.375rem, calc(var(--vh) * 4), 2.5rem);
	}
</style>
