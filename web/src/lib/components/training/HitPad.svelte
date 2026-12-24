<script lang="ts">
	// For games at one field: did the dart hit, and where?
	import { dartLabel } from '#lib/engine/checkout.ts';
	import type { Ring } from '#lib/engine/training.ts';
	import type { Run } from '#lib/training/run.svelte.ts';
	import Key from '#lib/components/scoring/Key.svelte';
	import UndoIcon from '#lib/components/scoring/UndoIcon.svelte';

	let { run }: { run: Run } = $props();

	const KINDS = ['num', 'num', 'double', 'treble'] as const;
	let target = $derived(run.round.target);
	let ring = $derived<Ring>(run.saved.drill.name === 'number' ? run.saved.drill.ring : 'double');
	let multipliers = $derived(
		ring === 'double' ? [2] : ring === 'treble' ? [3] : target === 25 ? [1, 2] : [1, 2, 3]
	);
</script>

<div class="pad" role="group" aria-label="Hit or miss">
	<div class="hits" class:one={multipliers.length === 1}>
		{#each multipliers as multiplier (multiplier)}
			{@const label = dartLabel({ segment: target, multiplier })}
			<Key onpress={() => run.throw({ segment: target, multiplier })} kind={KINDS[multiplier]}>
				{multipliers.length === 1 ? `Hit ${label}` : label}
			</Key>
		{/each}
	</div>
	<div class="rest">
		<Key onpress={() => run.undo()} kind="act" label="Undo" disabled={!run.undoable}>
			<UndoIcon />Undo
		</Key>
		<div class="miss"><Key onpress={() => run.pressMiss()} label="Miss">Miss</Key></div>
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
		--key-fs: clamp(1.5rem, calc(var(--vh) * 5), 3.5rem);
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: var(--gap);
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
