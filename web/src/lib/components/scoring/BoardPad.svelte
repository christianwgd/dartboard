<script lang="ts">
	import type { NumberInput } from '#lib/scoring/input.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: NumberInput } = $props();

	const numbers = Array.from({ length: 20 }, (_, i) => i + 1);
	let prefix = $derived(
		scorer.modifier === 'double' ? 'D' : scorer.modifier === 'treble' ? 'T' : ''
	);
</script>

<div class="pad" role="group" aria-label="Number keypad">
	{#each numbers as n (n)}
		<Key onpress={() => scorer.pressNumber(n)} label={`${prefix || 'Single '}${n}`}>
			{prefix}{n}
		</Key>
	{/each}
	<Key
		onpress={() => scorer.pressNumber(25)}
		disabled={scorer.modifier === 'treble'}
		label={scorer.modifier === 'double' ? 'Double bull' : 'Twenty-five'}
	>
		{scorer.modifier === 'double' ? 'Bull' : '25'}
	</Key>
	<Key onpress={() => scorer.pressMiss()} kind="act">Miss</Key>
	<Key onpress={() => scorer.toggle('double')} kind="mod" pressed={scorer.modifier === 'double'}>
		Double
	</Key>
	<Key onpress={() => scorer.toggle('treble')} kind="mod" pressed={scorer.modifier === 'treble'}>
		Treble
	</Key>
	<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
		<UndoIcon />Undo
	</Key>
</div>

<style>
	.pad {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		grid-template-rows: repeat(5, minmax(var(--k), 1fr));
		gap: var(--gap);
		height: 100%;
		max-width: 720px;
		margin: 0 auto;
	}
</style>
