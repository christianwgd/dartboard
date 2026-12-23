<script lang="ts">
	import { onMount } from 'svelte';
	import { listMatches, type MatchSummary } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import MatchRow from '#lib/components/MatchRow.svelte';
	import { lines } from '#lib/matchview.ts';
	import { session } from '#lib/session.svelte.ts';

	let live = $state<MatchSummary[]>([]);
	let recent = $state<MatchSummary[] | null>(null);
	let failure = $state<string | null>(null);

	async function load() {
		failure = null;
		const meId = session.user?.player?.id;
		const [liveResult, recentResult] = await Promise.all([
			meId === undefined
				? Promise.resolve(null)
				: listMatches({ status: 'live', playerId: meId, limit: 5 }),
			listMatches({ limit: 8 })
		]);
		if (liveResult?.ok) live = liveResult.data;
		if (recentResult.ok) recent = recentResult.data;
		else failure = recentResult.message;
	}

	onMount(load);

	const resume = $derived(live[0] ?? null);
	const finished = $derived((recent ?? []).filter((m) => m.status !== 'live'));
</script>

<svelte:head>
	<title>Home - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Home</h1>

	<div class="start-row">
		{#if resume}
			{@const l = lines(resume)}
			<a class="btn btn-main big" href={href(`/match/${resume.id}`)}>
				<span class="big-title">Resume match</span>
				<span class="big-sub">
					{l.map((x) => `${x.name} ${x.score}`).join(', ')}
				</span>
			</a>
			<a class="btn big quiet" href={href('/play')}>Quick play</a>
		{:else}
			<a class="btn btn-main big" href={href('/play')}>
				<span class="big-title">Quick play</span>
				<span class="big-sub">Pick players, pick the game, throw.</span>
			</a>
		{/if}
	</div>

	<section aria-labelledby="recent">
		<h2 id="recent">Recent matches</h2>

		{#if failure}
			<p class="error" role="status">{failure}</p>
		{:else if recent === null}
			<p class="muted" aria-live="polite">Loading...</p>
		{:else if finished.length === 0}
			<p class="muted empty">
				No matches yet. Start a quick play match and it will show up here with the score.
			</p>
		{:else}
			<ul class="rows">
				{#each finished as match (match.id)}
					<li>
						<MatchRow {match} />
					</li>
				{/each}
			</ul>
		{/if}
		{#if recent !== null && recent.length > 0}
			<a class="btn all" href={href('/matches')}>All matches</a>
		{/if}
	</section>
</div>

<style>
	.start-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin-bottom: var(--space-6);
	}

	.big {
		flex: 1 1 18rem;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: var(--space-1);
		min-height: 96px;
		padding: var(--space-4) var(--space-5);
		text-align: left;
	}

	.big.quiet {
		flex: 0 1 12rem;
		align-items: center;
		font-family: var(--font-display);
		font-size: 1.375rem;
	}

	.big-title {
		font-family: var(--font-display);
		font-size: 1.875rem;
		line-height: 1.1;
	}

	.big-sub {
		font-size: 1.0625rem;
		font-weight: 500;
	}

	h2 {
		margin-bottom: var(--space-4);
		font-size: 1.5rem;
	}

	.muted {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.empty {
		max-width: 30rem;
	}

	.rows > li {
		padding: 0;
	}

	.all {
		margin-top: var(--space-4);
	}
</style>
