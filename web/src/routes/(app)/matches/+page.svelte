<script lang="ts">
	import {
		canDeleteMatch,
		canWatchMatch,
		deleteMatch,
		listMatches,
		type MatchStatus,
		type MatchSummary
	} from '#lib/api/matches.ts';
	import MatchRow from '#lib/components/MatchRow.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import WatchButton from '#lib/components/WatchButton.svelte';
	import { lines } from '#lib/matchview.ts';
	import { forgetMatch } from '#lib/scoring/saved.ts';
	import { session } from '#lib/session.svelte.ts';

	const PAGE = 25;
	const filters: { value: MatchStatus | 'all'; label: string }[] = [
		{ value: 'all', label: 'All' },
		{ value: 'live', label: 'Live' },
		{ value: 'done', label: 'Finished' },
		{ value: 'aborted', label: 'Stopped' }
	];

	let filter = $state<MatchStatus | 'all'>('all');
	let matches = $state.raw<MatchSummary[] | null>(null);
	let more = $state(false);
	let loading = $state(false);
	let failure = $state<string | null>(null);

	// Deleting asks in the row itself, one match at a time.
	let asking = $state<MatchSummary['id'] | null>(null);
	let busy = $state(false);
	let problem = $state<string | null>(null);
	let done = $state('');

	let round = 0;
	async function load(status: MatchStatus | 'all', after: MatchSummary[]) {
		const mine = ++round;
		loading = true;
		failure = null;
		const result = await listMatches({
			status: status === 'all' ? undefined : status,
			limit: PAGE,
			before: after.at(-1)?.createdAt
		});
		if (mine !== round) return; // Another filter was picked meanwhile.
		loading = false;
		if (!result.ok) {
			failure = result.message;
			return;
		}
		matches = [...after, ...result.data];
		more = result.data.length === PAGE;
	}

	$effect(() => {
		matches = null;
		more = false;
		asking = null;
		done = '';
		void load(filter, []);
	});

	function names(match: MatchSummary) {
		return lines(match)
			.map((line) => line.name)
			.join(' v ');
	}

	function ask(id: MatchSummary['id'] | null) {
		asking = id;
		problem = null;
		done = '';
	}

	async function remove(match: MatchSummary) {
		if (busy) return;
		busy = true;
		problem = await deleteMatch(match.id);
		busy = false;
		if (problem !== null) return;
		forgetMatch(match.id);
		matches = (matches ?? []).filter((m) => m.id !== match.id);
		asking = null;
		done = `Deleted ${names(match)}.`;
	}
</script>

<svelte:head>
	<title>Matches - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Matches</h1>

	<div class="filter">
		<Segmented legend="Show" name="status" options={filters} bind:value={filter} />
	</div>

	<p class="done" role="status">{done}</p>

	{#if matches !== null}
		{#if matches.length === 0}
			<p class="muted">No matches here.</p>
		{:else}
			<ul class="rows">
				{#each matches as match (match.id)}
					<li>
						<div class="row">
							<MatchRow {match} />
							{#if canWatchMatch(match, session.user)}<WatchButton {match} />{/if}
							{#if canDeleteMatch(match, session.user) && asking !== match.id}
								<button
									type="button"
									class="btn"
									aria-label="Delete {names(match)}"
									onclick={() => ask(match.id)}
								>
									Delete
								</button>
							{/if}
						</div>
						{#if asking === match.id}
							<div class="ask" role="group" aria-label="Delete {names(match)}">
								<p>
									{match.status === 'live' ? 'This match is still running. ' : ''}Delete it for
									good? It also disappears from everyone's statistics.
								</p>
								<button
									type="button"
									class="btn danger"
									disabled={busy}
									onclick={() => remove(match)}
								>
									{busy ? 'Deleting...' : 'Delete match'}
								</button>
								<button type="button" class="btn" disabled={busy} onclick={() => ask(null)}>
									Keep
								</button>
								{#if problem}<p class="error" role="alert">{problem}</p>{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{:else if !failure}
		<p class="muted" aria-live="polite">Loading...</p>
	{/if}

	{#if failure}
		<p class="error" role="alert">{failure}</p>
	{/if}
	{#if more || failure}
		<button
			class="btn more"
			type="button"
			disabled={loading}
			onclick={() => load(filter, matches ?? [])}
		>
			{failure ? 'Try again' : loading ? 'Loading...' : 'Show older matches'}
		</button>
	{/if}
</div>

<style>
	.filter {
		max-width: 34rem;
	}

	.done {
		min-height: 1.5em;
		margin: var(--space-3) 0;
		color: var(--sisal);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.muted {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.rows > li {
		display: block;
		padding: 0;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.row > :global(.match) {
		flex: 1 1 0;
		min-width: 0;
	}

	.row .btn {
		flex: none;
	}

	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		margin: 0 0 var(--space-4);
		padding: var(--space-2) 0 var(--space-2) var(--space-4);
		border-left: 4px solid var(--flight);
	}

	.ask p {
		flex: 1 1 100%;
		font-size: 1.125rem;
	}

	.ask .error {
		margin: 0;
	}

	.danger {
		border-color: var(--flight);
		font-weight: 700;
	}

	.more {
		margin-top: var(--space-5);
	}
</style>
