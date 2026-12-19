<script lang="ts">
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();

	// Every dart has its own key: all singles, all doubles, all trebles, each as 1-10 over 11-20.
	const numbers = Array.from({ length: 20 }, (_, i) => i + 1);
	const rings = [
		{ multiplier: 1, prefix: '', name: 'Single', kind: 'num' },
		{ multiplier: 2, prefix: 'D', name: 'Double', kind: 'double' },
		{ multiplier: 3, prefix: 'T', name: 'Treble', kind: 'treble' }
	] as const;
	let waiting = $derived(scorer.complete && scorer.selected === null);
</script>

<div class="pad" role="group" aria-label="Keypad with all fields">
	{#each rings as ring, r (ring.multiplier)}
		<!-- The trebles make room for the Next key; hiding them keeps their keys in place. -->
		<div class="block" class:covered={waiting && r === 2} style:grid-row={r + 1}>
			{#each numbers as n (n)}
				<Key
					onpress={() => scorer.pressDart(n, ring.multiplier)}
					kind={ring.kind}
					disabled={waiting && r < 2}
					label="{ring.name} {n}"
				>
					{ring.prefix}{n}
				</Key>
			{/each}
		</div>
	{/each}
	{#if waiting}
		<div class="confirm">
			<Key onpress={() => scorer.next()} kind="next">{scorer.nextLabel}</Key>
		</div>
	{/if}
	<div class="side" style:grid-row="1">
		<Key onpress={() => scorer.pressDart(25, 1)} disabled={waiting} label="Twenty-five">25</Key>
	</div>
	<div class="side" style:grid-row="2">
		<Key
			onpress={() => scorer.pressDart(25, 2)}
			disabled={waiting}
			kind="double"
			label="Double bull"
		>
			Bull
		</Key>
	</div>
	<div class="side" style:grid-row="3">
		<Key onpress={() => scorer.pressMiss()} disabled={waiting} kind="act">Miss</Key>
		<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
			<UndoIcon />Undo
		</Key>
	</div>
</div>

<style>
	.pad {
		--k: 40px;
		--gap: 5px;
		--key-fs: clamp(1.0625rem, calc(var(--vh) * 2.3), 1.5rem);
		display: grid;
		grid-template-columns: minmax(0, 10fr) minmax(0, 1.1fr);
		grid-template-rows: repeat(3, minmax(0, 1fr));
		gap: 12px 10px;
		height: 100%;
	}

	.block {
		grid-column: 1;
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 1fr));
		grid-template-rows: repeat(2, minmax(0, 1fr));
		gap: var(--gap);
	}

	.covered {
		visibility: hidden;
	}

	.confirm {
		grid-column: 1;
		grid-row: 3;
		--key-fs: clamp(1.5rem, calc(var(--vh) * 3.4), 2.25rem);
	}

	.side {
		grid-column: 2;
		display: grid;
		grid-auto-rows: minmax(0, 1fr);
		gap: var(--gap);
	}
</style>
