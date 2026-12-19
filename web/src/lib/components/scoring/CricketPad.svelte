<script lang="ts">
	import { FIELDS } from '#lib/engine/cricket.ts';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();

	// One key per dart that can count: all singles, all doubles, all trebles.
	const numbers = FIELDS.filter((field) => field !== 25);
	const rings = [
		{ multiplier: 1, prefix: '', name: 'Single', kind: 'num' },
		{ multiplier: 2, prefix: 'D', name: 'Double', kind: 'double' },
		{ multiplier: 3, prefix: 'T', name: 'Treble', kind: 'treble' }
	] as const;
	let waiting = $derived(scorer.complete && scorer.selected === null);
</script>

<div class="pad" role="group" aria-label="Cricket keypad">
	{#each rings as ring, r (ring.multiplier)}
		{#each numbers as n, i (n)}
			<div style:grid-area="{r + 1} / {i + 1}">
				<Key
					onpress={() => scorer.pressDart(n, ring.multiplier)}
					kind={ring.kind}
					disabled={waiting}
					label="{ring.name} {n}"
				>
					{ring.prefix}{n}
				</Key>
			</div>
		{/each}
	{/each}
	<div style:grid-area="1 / 7">
		<Key onpress={() => scorer.pressDart(25, 1)} disabled={waiting} label="Twenty-five">25</Key>
	</div>
	<div style:grid-area="2 / 7 / 4 / 8">
		<Key
			onpress={() => scorer.pressDart(25, 2)}
			disabled={waiting}
			kind="double"
			label="Double bull"
		>
			Bull
		</Key>
	</div>
	<div style:grid-area="4 / 1 / 5 / 3">
		<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
			<UndoIcon />Undo
		</Key>
	</div>
	<div style:grid-area="4 / 3 / 5 / 8">
		{#if waiting}
			<Key onpress={() => scorer.next()} kind="next">{scorer.nextLabel}</Key>
		{:else}
			<Key onpress={() => scorer.pressMiss()} kind="act" label="Miss">Miss or other number</Key>
		{/if}
	</div>
</div>

<style>
	.pad {
		--k: 36px;
		--gap: 6px;
		--key-fs: clamp(0.9375rem, min(calc(var(--vh) * 3), calc(var(--pad-now) / 18)), 1.75rem);
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		grid-template-rows: repeat(4, minmax(0, 1fr));
		gap: var(--gap);
		height: 100%;
		max-width: 860px;
		margin: 0 auto;
	}
</style>
