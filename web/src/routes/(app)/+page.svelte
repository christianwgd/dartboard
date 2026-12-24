<script lang="ts">
	import { onMount } from 'svelte';
	import type { Award } from '#lib/achievements.ts';
	import { latestAwards } from '#lib/api/achievements.ts';
	import { canWatchMatch, listMatches, type MatchSummary } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import AwardRow from '#lib/components/AwardRow.svelte';
	import MatchRow from '#lib/components/MatchRow.svelte';
	import WatchButton from '#lib/components/WatchButton.svelte';
	import { lines } from '#lib/matchview.ts';
	import { resumable } from '#lib/scoring/saved.ts';
	import { session } from '#lib/session.svelte.ts';

	/** A match nobody ended is not worth offering to watch the next day. */
	const RUNNING_MS = 24 * 3600_000;

	let live = $state<MatchSummary[]>([]);
	let running = $state<MatchSummary[]>([]);
	let recent = $state<MatchSummary[] | null>(null);
	let failure = $state<string | null>(null);
	let awards = $state.raw<Award[]>([]);

	async function load() {
		failure = null;
		void latestAwards(6).then((data) => (awards = data ?? []));
		const meId = session.user?.player?.id;
		const [liveResult, recentResult, runningResult] = await Promise.all([
			meId === undefined
				? Promise.resolve(null)
				: listMatches({ status: 'live', playerId: meId, limit: 5 }),
			listMatches({ limit: 8 }),
			listMatches({ status: 'live', limit: 20 })
		]);
		if (liveResult?.ok) live = liveResult.data;
		if (runningResult.ok) {
			running = runningResult.data
				.filter(
					(m) => canWatchMatch(m, session.user) && Date.now() - Date.parse(m.createdAt) < RUNNING_MS
				)
				.slice(0, 3);
		}
		if (recentResult.ok) recent = recentResult.data;
		else failure = recentResult.message;
	}

	onMount(load);

	const resume = $derived(live[0] ?? null);
	/** While the server is out of reach: the match on this device. */
	const saved = $derived(failure ? (resumable()[0] ?? null) : null);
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
		{:else if saved}
			<a class="btn btn-main big" href={href(`/match/${saved.id}`)}>
				<span class="big-title">Resume match</span>
				<span class="big-sub">{saved.names.join(', ')}</span>
			</a>
		{:else}
			<a class="btn btn-main big" href={href('/play')}>
				<span class="big-title">Quick play</span>
				<span class="big-sub">Pick players, pick the game, throw.</span>
			</a>
		{/if}
		<a class="btn big quiet" href={href('/training')}>Training</a>
	</div>

	{#if running.length > 0}
		<section aria-labelledby="running">
			<h2 id="running">Live now</h2>
			<ul class="rows">
				{#each running as match (match.id)}
					<li class="running">
						<MatchRow {match} />
						<WatchButton {match} />
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if awards.length > 0}
		<section aria-labelledby="awards">
			<h2 id="awards">Latest achievements</h2>
			<div class="awards"><AwardRow {awards} /></div>
			<a class="btn all" href={href('/achievements')}>All achievements</a>
		</section>
	{/if}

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
		flex: 3 1 18rem;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: var(--space-1);
		min-height: 96px;
		padding: var(--space-4) var(--space-5);
		text-align: left;
	}

	/* Two of them share a row on a phone. */
	.big.quiet {
		flex: 1 1 7.5rem;
		padding: var(--space-3);
		align-items: center;
		font-family: var(--font-display);
		font-size: clamp(1.0625rem, 5.4vw, 1.375rem);
		text-align: center;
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

	.running {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.running > :global(.match) {
		flex: 1 1 0;
		min-width: 0;
	}

	section + section {
		margin-top: var(--space-6);
	}

	/* On a phone three are enough, so the matches stay in reach. */
	@media (max-width: 600px) {
		.awards :global(li:nth-child(n + 4)) {
			display: none;
		}
	}

	.all {
		margin-top: var(--space-4);
	}
</style>
