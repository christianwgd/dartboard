<script lang="ts">
	import { dartLabel } from '#lib/engine/checkout.ts';
	import type { LastTurn } from '#lib/scoring/model.ts';

	let { last }: { last: LastTurn } = $props();
</script>

<span class="last">
	<span class="line">
		<span class="k">Last</span>
		<span class="sum num">{last.isBust ? 'Bust' : last.scored}</span>
	</span>
	{#if last.darts.length > 0}
		<span class="how num">{last.darts.map(dartLabel).join(' ')}</span>
	{/if}
</span>

<style>
	.last {
		display: var(--last, flex);
		flex: none;
		flex-direction: var(--last-dir, column);
		align-items: var(--last-align, flex-end);
		gap: 0 var(--last-gap, var(--space-2));
		font-size: var(--small-fs);
		line-height: 1.2;
		white-space: nowrap;
		color: var(--muted);
	}

	.line {
		display: flex;
		align-items: baseline;
		gap: 0.4em;
	}

	.k {
		display: var(--last-label, inline);
	}

	.sum {
		font-size: var(--row-fs);
		font-weight: 700;
		line-height: 1.1;
		color: var(--chalk);
	}

	.how {
		display: var(--last-darts, inline);
	}
</style>
