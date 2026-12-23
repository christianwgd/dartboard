<script lang="ts">
	// Chalk tally of legs: one stroke per leg needed, filled for each leg won.
	let { won, needed, label }: { won: number; needed: number; label: string } = $props();
</script>

<span class="pips" role="img" aria-label="{label}: {won} of {needed}">
	{#each Array.from({ length: Math.min(needed, 11) }, (_, i) => i) as i (i)}
		<span class="pip" class:won={i < won}></span>
	{/each}
</span>

<style>
	.pips {
		display: inline-flex;
		align-items: flex-end;
		gap: var(--pip-gap, 6px);
	}

	.pip {
		width: var(--pip-w, 7px);
		height: var(--pip-h, 26px);
		border: 2px solid var(--muted);
		border-radius: 2px;
	}

	.pip.won {
		background: var(--brass);
		border-color: var(--brass);
	}
</style>
