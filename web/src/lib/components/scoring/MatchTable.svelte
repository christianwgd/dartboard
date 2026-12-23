<script lang="ts">
	// Everyone's figures for a match that is over; the summary and the watch page share it.
	import type { MatchOut } from '#lib/api/matches.ts';
	import { isCricket } from '#lib/engine/cricket.ts';
	import type { SeatStats } from '#lib/scoring/model.ts';

	let { match, stats, winner }: { match: MatchOut; stats: SeatStats[]; winner: number } = $props();

	let cricket = $derived(isCricket(match.config));
</script>

<table>
	<thead>
		<tr>
			<th scope="col">Player</th>
			<th scope="col" class="n">Legs</th>
			<th scope="col" class="n">
				{#if cricket}
					<span class="short">MPR</span><span class="long">Marks per round</span>
				{:else}
					<span class="short">Avg</span><span class="long">Average</span>
				{/if}
			</th>
			<th scope="col" class="n">
				{#if cricket}
					<span class="short">Best</span><span class="long">Most marks</span>
				{:else}
					<span class="short">High</span><span class="long">Highest turn</span>
				{/if}
			</th>
			{#if !cricket}
				<th scope="col" class="n">
					<span class="short">Out</span><span class="long">Checkout</span>
				</th>
			{/if}
		</tr>
	</thead>
	<tbody>
		{#each match.players as p (p.seat)}
			{@const s = stats[p.seat]}
			<tr class:champ={p.seat === winner}>
				<th scope="row">{p.displayName}</th>
				<td class="n num">{s.legsWon}</td>
				<td class="n num">{s.average.toFixed(cricket ? 2 : 1)}</td>
				<td class="n num">{s.highestTurn}</td>
				{#if !cricket}<td class="n num">{s.bestCheckout ?? '–'}</td>{/if}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	table {
		width: 100%;
		max-width: var(--table-w, 64rem);
		border-collapse: collapse;
		font-size: var(--table-fs);
	}

	th,
	td {
		padding: 0.25em 0.5em 0.25em 0;
		border-bottom: 1px solid var(--line);
		text-align: left;
		font-weight: 500;
	}

	thead th {
		font-size: 0.65em;
		color: var(--muted);
	}

	tbody th {
		font-weight: 700;
		overflow-wrap: break-word;
	}

	.n {
		text-align: right;
		padding-right: var(--space-2);
	}

	.long {
		display: none;
	}

	@media (min-width: 560px) {
		.long {
			display: inline;
		}

		.short {
			display: none;
		}
	}

	tr.champ th,
	tr.champ td {
		font-weight: 800;
	}
</style>
