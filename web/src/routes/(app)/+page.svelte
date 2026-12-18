<script lang="ts">
	import { href } from '#lib/base.ts';
	import { session } from '#lib/session.svelte.ts';

	const leagues = $derived(session.leagues ?? []);
</script>

<svelte:head>
	<title>Home - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Home</h1>

	<div class="grid">
		<section aria-labelledby="quick-play">
			<h2 id="quick-play">Play</h2>
			<button class="btn btn-main" type="button" disabled aria-describedby="quick-play-note">
				Quick play
			</button>
			<p id="quick-play-note">Match setup comes next.</p>
		</section>

		<section aria-labelledby="recent">
			<h2 id="recent">Recent matches</h2>
			<p>
				Nothing played yet. Finished matches will be listed here, newest first, once you can score
				them.
			</p>
		</section>
	</div>

	{#if leagues.length > 0}
		<section class="leagues" aria-labelledby="your-leagues">
			<h2 id="your-leagues">Leagues</h2>
			<ul>
				{#each leagues as league (league.id)}
					<li>{league.name}</li>
				{/each}
			</ul>
			<a href={href('/leagues')}>All leagues</a>
		</section>
	{/if}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-6);
		align-items: start;
	}

	@media (max-width: 720px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}

	h2 {
		margin-bottom: var(--space-4);
		font-size: 1.5rem;
	}

	section p {
		color: var(--muted);
		font-size: 1.125rem;
		max-width: 30rem;
	}

	button {
		width: 100%;
		min-height: 96px;
		font-size: 1.75rem;
		font-family: var(--font-display);
	}

	#quick-play-note {
		margin-top: var(--space-3);
	}

	.leagues {
		margin-top: var(--space-6);
		color: var(--muted);
	}

	.leagues h2 {
		color: var(--chalk);
	}

	.leagues ul {
		margin: 0 0 var(--space-3);
		padding: 0;
		list-style: none;
		font-size: 1.125rem;
	}

	.leagues a {
		display: inline-flex;
		align-items: center;
		min-height: 56px;
		font-size: 1.125rem;
	}
</style>
