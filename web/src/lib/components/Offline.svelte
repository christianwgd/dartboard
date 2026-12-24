<script lang="ts">
	import { href } from '#lib/base.ts';
	import { resumable } from '#lib/scoring/saved.ts';
	import { session } from '#lib/session.svelte.ts';
	import { trainee } from '#lib/training/saved.ts';

	const matches = resumable();
	const canTrain = trainee() !== null;
	let trying = $state(false);

	async function retry() {
		trying = true;
		await session.load();
		trying = false;
	}
</script>

<svelte:head>
	<title>No connection - Dartboard</title>
</svelte:head>

<main>
	<h1>No connection</h1>
	<p>
		{matches.length > 0
			? 'The server cannot be reached. You can keep scoring; everything is sent once it is back.'
			: 'The server cannot be reached. This page opens by itself once it is back.'}
	</p>
	{#each matches as match (match.id)}
		<a class="btn btn-main match" href={href(`/match/${match.id}`)}>
			<span class="title">Resume match</span>
			<span>{match.names.join(', ')}</span>
			{#if match.waiting > 0}
				<span>{match.waiting === 1 ? '1 turn' : `${match.waiting} turns`} not sent yet</span>
			{/if}
		</a>
	{/each}
	{#if canTrain}<a class="btn" href={href('/training')}>Training</a>{/if}
	<button class="btn" type="button" disabled={trying} onclick={retry}>
		{trying ? 'Trying...' : 'Try again'}
	</button>
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-4);
		max-width: 34rem;
		margin: 0 auto;
		padding: var(--space-7) var(--space-5);
	}

	p {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.match {
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		width: 100%;
		padding: var(--space-4) var(--space-5);
		text-align: left;
	}

	.title {
		font-family: var(--font-display);
		font-size: 1.5rem;
		line-height: 1.1;
	}
</style>
