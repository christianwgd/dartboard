<script lang="ts">
	// One match in a list: who played, the score and when. Opens the match.
	import type { MatchSummary } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import { lines, plainDate, target } from '#lib/matchview.ts';

	let { match }: { match: MatchSummary } = $props();
</script>

<a class="match" href={href(`/match/${match.id}`)}>
	<span class="players">
		{#each lines(match) as line (line.playerId)}
			<span class="p" class:won={line.won}>
				<span class="pn">{line.name}</span>
				<span class="num ps">{line.score}</span>
			</span>
		{/each}
	</span>
	<span class="meta">
		<span class="when">{plainDate(match.finishedAt ?? match.createdAt)}</span>
		<span class="what">
			{match.status === 'done'
				? target(match)
				: match.status === 'live'
					? 'Live'
					: 'Stopped'}{match.league ? `, ${match.league.name}` : ''}
		</span>
	</span>
</a>

<style>
	.match {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-5);
		width: 100%;
		min-height: 72px;
		padding: var(--space-3) var(--space-2);
		color: inherit;
		text-decoration: none;
	}

	.match:active {
		background: var(--slate-2);
	}

	.players {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-5);
		min-width: 0;
	}

	.p {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-2);
		color: var(--muted);
	}

	.ps {
		font-size: 1.5rem;
		font-weight: 600;
	}

	.p.won {
		color: var(--chalk);
		font-weight: 700;
	}

	.p.won .ps {
		color: var(--sisal);
		font-weight: 800;
	}

	.meta {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		margin-left: auto;
		line-height: 1.25;
	}

	.when {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.what {
		color: var(--muted);
		font-size: 1rem;
	}
</style>
