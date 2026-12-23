<script lang="ts">
	// Around the Clock: how often a player hits each number when aiming at it.
	import { fmtCount, type AtcStats } from '#lib/statsview.ts';

	let { numbers }: { numbers: AtcStats['numbers'] } = $props();

	let byNumber = $derived(new Map(numbers.map((n) => [n.number, n])));
	const ALL = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];
</script>

<ul>
	{#each ALL as number (number)}
		{@const n = byNumber.get(number)}
		{@const rate = n ? Math.round((100 * n.hits) / n.darts) : null}
		<li>
			<span class="label">{number === 25 ? 'Bull' : number}</span>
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
