<script lang="ts">
	// How often a player hits each number when aiming at it, or each double.
	import { fmtCount, type AtcStats } from '#lib/statsview.ts';

	let { numbers, doubles = false }: { numbers: AtcStats['numbers']; doubles?: boolean } = $props();

	let byNumber = $derived(new Map(numbers.map((n) => [n.number, n])));
	const ALL = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];
	// Nobody aims at every double, so only those thrown at are worth a line.
	let shown = $derived(doubles ? ALL.filter((n) => byNumber.has(n)) : ALL);
</script>

<ul>
	{#each shown as number (number)}
		{@const n = byNumber.get(number)}
		{@const rate = n ? Math.round((100 * n.hits) / n.darts) : null}
		<li>
			<span class="label">{number === 25 ? 'Bull' : `${doubles ? 'D' : ''}${number}`}</span>
			<span class="track" aria-hidden="true">
				<span class="bar" style:width="{rate ?? 0}%"></span>
			</span>
			<span class="num rate">{rate === null ? fmtCount(null) : `${rate}%`}</span>
			<span class="num darts">{n ? `${n.hits} of ${n.darts}` : ''}</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
		gap: 0 var(--space-6);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 2.75rem minmax(0, 1fr) 3.25rem 5.5rem;
		align-items: center;
		gap: var(--space-2);
		min-height: 44px;
		border-bottom: 1px solid var(--line);
	}

	.label {
		font-family: var(--font-display);
		font-size: 1.25rem;
		font-weight: 700;
	}

	.track {
		height: 8px;
		border-radius: 4px;
		background: var(--slate-2);
		overflow: hidden;
	}

	.bar {
		display: block;
		height: 100%;
		background: var(--brass);
	}

	.rate {
		text-align: right;
		font-weight: 600;
	}

	.darts {
		text-align: right;
		color: var(--muted);
		font-size: 1rem;
	}
</style>
