<script lang="ts">
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import DeleteMatch from './DeleteMatch.svelte';
	import MatchTable from './MatchTable.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let {
		scorer,
		onrematch,
		ondone
	}: {
		scorer: Scorer;
		/** Starts it with this seat throwing first; false when that failed. */
		onrematch: (first: number) => Promise<boolean>;
		ondone: () => void;
	} = $props();

	let match = $derived(scorer.match!);
	let view = $derived(scorer.base!);
	let winner = $derived(view.winner ?? 0);
	let setsPlayed = $derived(match.config.setsToWin !== null);
	let busy = $state(false);
	let first = $state(0);
	// The winner leads the score line, then the rest in seat order.
	let order = $derived([
		winner,
		...match.players.map((p) => p.seat).filter((seat) => seat !== winner)
	]);

	function score(seat: number): number {
		return setsPlayed ? view.seats[seat].sets : scorer.stats[seat].legsWon;
	}

	async function rematch() {
		busy = true;
		if (!(await onrematch(first))) busy = false;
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

	<MatchTable {match} stats={scorer.stats} {winner} />

	{#if match.players.length > 1}
		<label class="first">
			<span>Throws first</span>
			<select bind:value={first} disabled={busy}>
				{#each match.players as player (player.seat)}
					<option value={player.seat}>{player.displayName}</option>
				{/each}
			</select>
		</label>
	{/if}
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
		/* Rows share the height that the heading and the buttons leave. */
		--table-fs: clamp(
			0.8125rem,
			min(3.4vw, calc((var(--vh) * 100 - 300px) / (var(--rows) + 1) / 2)),
			1.75rem
		);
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

	.unit {
		width: 100%;
		font-size: var(--table-fs);
	}

	.first {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		color: var(--muted);
	}

	.first select {
		flex: 0 1 14rem;
		min-width: 0;
		min-height: 44px;
		padding: 0 var(--space-3);
		border: 1px solid var(--line);
		border-radius: 8px;
		background: var(--slate-2);
		color: var(--chalk);
		font: inherit;
		font-weight: 700;
		text-overflow: ellipsis;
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
