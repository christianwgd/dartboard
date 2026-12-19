<script lang="ts">
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import DeleteMatch from './DeleteMatch.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer, onrematch, ondone }: { scorer: Scorer; onrematch: () => void; ondone: () => void } =
		$props();

	let match = $derived(scorer.match!);
	let view = $derived(scorer.base!);
	let winner = $derived(view.winner ?? 0);
	let setsPlayed = $derived(match.config.setsToWin !== null);
	let busy = $state(false);
	// The winner leads the score line, then the rest in seat order.
	let order = $derived([
		winner,
		...match.players.map((p) => p.seat).filter((seat) => seat !== winner)
	]);

	function score(seat: number): number {
		return setsPlayed ? view.seats[seat].sets : scorer.stats[seat].legsWon;
	}

	function avg(n: number) {
		return n.toFixed(scorer.cricket ? 2 : 1);
	}

	async function rematch() {
		busy = true;
		onrematch();
	}
</script>

<section class="summary" aria-labelledby="won" style:--rows={match.players.length}>
	<div class="head" class:sweep={scorer.touched}>
		<h2 id="won">{match.players[winner].displayName} wins</h2>
		<p class="result score">
			{#each order as seat, i (seat)}
				{#if i > 0}<span class="dash">–</span>{/if}
				<span class:champ={seat === winner}>{score(seat)}</span>
			{/each}
		</p>
		<p class="unit">{setsPlayed ? 'sets' : 'legs'}</p>
	</div>

	<table>
		<thead>
			<tr>
				<th scope="col">Player</th>
				<th scope="col" class="n">Legs</th>
				<th scope="col" class="n">
					{#if scorer.cricket}
						<span class="short">MPR</span><span class="long">Marks per round</span>
					{:else}
						<span class="short">Avg</span><span class="long">Average</span>
					{/if}
				</th>
				<th scope="col" class="n">
					{#if scorer.cricket}
						<span class="short">Best</span><span class="long">Most marks</span>
					{:else}
						<span class="short">High</span><span class="long">Highest turn</span>
					{/if}
				</th>
				{#if !scorer.cricket}
					<th scope="col" class="n">
						<span class="short">Out</span><span class="long">Checkout</span>
					</th>
				{/if}
			</tr>
		</thead>
		<tbody>
			{#each match.players as p (p.seat)}
				{@const s = scorer.stats[p.seat]}
				<tr class:champ={p.seat === winner}>
					<th scope="row">{p.displayName}</th>
					<td class="n num">{s.legsWon}</td>
					<td class="n num">{avg(s.average)}</td>
					<td class="n num">{s.highestTurn}</td>
					{#if !scorer.cricket}<td class="n num">{s.bestCheckout ?? '–'}</td>{/if}
				</tr>
			{/each}
		</tbody>
	</table>

	<div class="actions">
		<button class="btn btn-main" type="button" disabled={busy} onclick={rematch}>Rematch</button>
		<button class="btn" type="button" onclick={ondone}>Done</button>
		<button class="btn" type="button" disabled={!scorer.undoable} onclick={() => scorer.undo()}>
			<UndoIcon />Undo
		</button>
	</div>
	<div class="remove"><DeleteMatch {scorer} /></div>
</section>

<style>
	.summary {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: var(--space-4);
		min-height: 100%;
		padding: var(--space-4) clamp(var(--space-3), 4vw, var(--space-6));
		border-left: var(--bar-w) solid var(--brass);
	}

	.head {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
		min-width: 0;
	}

	.head.sweep {
		animation: sweep 420ms cubic-bezier(0.2, 0.7, 0.2, 1);
	}

	@keyframes sweep {
		from {
			clip-path: inset(0 100% 0 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}

	h2 {
		min-width: 0;
		font-size: clamp(2rem, min(9vw, calc(var(--vh) * 11)), 6rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.05;
		overflow-wrap: break-word;
	}

	.result {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-2);
		font-size: clamp(2rem, min(9vw, calc(var(--vh) * 11)), 6rem);
		font-weight: 800;
		color: var(--muted);
	}

	.result .champ {
		color: var(--brass);
	}

	.unit,
	table {
		width: 100%;
		max-width: 64rem;
		border-collapse: collapse;
		/* Rows share the height that the heading and the buttons leave. */
		font-size: clamp(
			0.8125rem,
			min(3.4vw, calc((var(--vh) * 100 - 300px) / (var(--rows) + 1) / 2)),
			1.75rem
		);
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

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: center;
	}

	.actions .btn {
		flex: 1 1 8rem;
		gap: var(--space-2);
		min-height: max(var(--k), 56px);
		max-width: 16rem;
		font-size: clamp(1.0625rem, 2.6vw, 1.375rem);
	}

	@media (prefers-reduced-motion: reduce) {
		.head.sweep {
			animation: none;
		}
	}
</style>
