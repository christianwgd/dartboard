<script lang="ts">
	// All three darts are in: nothing left to do but go on or take one back.
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();
</script>

<div class="pad" role="group" aria-label="Turn complete">
	<div class="next">
		<Key onpress={() => scorer.next()} kind="next">{scorer.nextLabel}</Key>
	</div>
	<div class="undo">
		<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
			<UndoIcon />Undo
		</Key>
	</div>
</div>

<style>
	.pad {
		display: grid;
		grid-template-rows: minmax(0, 3fr) minmax(var(--k), 1fr);
		gap: var(--gap);
		height: 100%;
	}

	.next {
		--key-fs: clamp(2rem, calc(var(--vh) * 5), 3.5rem);
	}

	.undo {
		--act-fs: clamp(1rem, calc(var(--vh) * 2.2), 1.375rem);
	}
</style>
