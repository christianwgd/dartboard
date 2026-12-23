<script lang="ts">
	// The end of a match: who won, by how much, and how everyone threw. It stays until a rematch.
	import type { MatchOut } from '#lib/api/matches.ts';
	import MatchTable from '#lib/components/scoring/MatchTable.svelte';
	import type { MatchView } from '#lib/engine/match.ts';
	import type { SeatStats } from '#lib/scoring/model.ts';

	let {
		match,
		view,
		stats,
		width,
		height
	}: { match: MatchOut; view: MatchView; stats: SeatStats[]; width: number; height: number } =
		$props();

	let winner = $derived(view.winner ?? 0);
	let sets = $derived(match.config.setsToWin !== null);
	let scores = $derived(
		[winner, ...match.players.map((p) => p.seat).filter((seat) => seat !== winner)].map((seat) =>
			sets ? view.seats[seat].sets : stats[seat].legsWon
		)
	);
	let title = $derived(Math.max(28, Math.min(height * 0.17, width * 0.09, 150)));
	// Many players make a long line of scores.
	let tally = $derived(Math.min(title * 0.85, (width * 0.88) / (scores.length * 1.65)));
	let text = $derived(
		Math.max(
			12,
			Math.min((height * 0.94 - title * 2.6) / (match.players.length + 1) / 1.9, width / 25, 44)
		)
	);
</script>

<section
	class="result"
	role="status"
	style:--title="{title}px"
	style:--tally="{tally}px"
	style:--table-fs="{text}px"
>
	<h2>{match.players[winner].displayName} wins</h2>
	<p class="tally score">
		{#each scores as score, i (i)}
			{#if i > 0}<span class="dash">–</span>{/if}<span class:champ={i === 0}>{score}</span>
		{/each}
		<span class="unit">{sets ? 'sets' : 'legs'}</span>
	</p>
	<MatchTable {match} {stats} {winner} />
</section>

<style>
	.result {
		--table-w: min(72rem, 100%);
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: 0 clamp(var(--space-4), 5vw, var(--space-7));
		overflow: hidden;
		background: var(--slate);
	}

	/* The brass of the winning moment draws back to the edge and uncovers the figures. */
	.result::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		z-index: 1;
		width: 100%;
		background: var(--brass);
		transform: scaleX(0.009);
		transform-origin: 0 0;
		animation: draw-back 620ms cubic-bezier(0.7, 0, 0.2, 1) backwards;
	}

	@keyframes draw-back {
		from {
			transform: none;
		}
	}

	h2,
	.tally {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	h2 {
		font-size: var(--title);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.15;
	}

	.tally {
		margin-bottom: calc(var(--title) * 0.25);
		color: var(--muted);
		font-size: var(--tally);
		font-weight: 800;
		line-height: 1.2;
	}

	.champ {
		color: var(--brass);
	}

	.dash {
		margin: 0 0.15em;
	}

	.unit {
		font-family: var(--font-ui);
		font-size: 0.4em;
		font-weight: 600;
	}

	h2,
	.tally,
	.result :global(tr) {
		animation: rise 420ms cubic-bezier(0.2, 0.7, 0.2, 1) 380ms backwards;
	}

	.tally {
		animation-delay: 470ms;
	}

	.result :global(tr) {
		animation-delay: 560ms;
	}

	.result :global(tbody tr) {
		animation-delay: 650ms;
	}

	.result :global(tbody tr:nth-child(2)) {
		animation-delay: 740ms;
	}

	.result :global(tbody tr:nth-child(n + 3)) {
		animation-delay: 830ms;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(0.6em);
		}
	}
</style>
