<script lang="ts">
	// A computer is up: the board shows where its darts land, and there is nothing to enter.
	import Board from '#lib/components/watch/Board.svelte';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();

	let hits = $derived(
		scorer.pending.map((dart, i) => ({ key: `${scorer.turns.length}-${i}`, dart }))
	);
</script>

<div class="pad" role="group" aria-label="The computer throws">
	<div class="board">
		<Board {hits} mood={scorer.view?.pendingResult?.isBust ? 'bust' : null} />
	</div>
	<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
		<UndoIcon />Undo
	</Key>
	<Key onpress={() => scorer.skipComputer()} kind="act">Skip</Key>
</div>

<style>
	.pad {
		--act-fs: clamp(1rem, calc(var(--vh) * 2.2), 1.375rem);
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-template-rows: minmax(0, 1fr) var(--k);
		gap: var(--gap);
		height: 100%;
	}

	.board {
		grid-column: 1 / -1;
		min-height: 0;
	}
</style>
