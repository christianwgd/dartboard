<script lang="ts">
	import { DEMO } from '#lib/demo/flag.ts';
	import { onMount } from 'svelte';
	import { api } from '#lib/api/default.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { href } from '#lib/base.ts';
	import { canEditLeague } from '#lib/people.ts';
	import { session } from '#lib/session.svelte.ts';
	import Notice from '#lib/components/Notice.svelte';

	type League = components['schemas']['LeagueOut'];

	let leagues = $state<League[] | null>(null);
	let failed = $state(false);

	const isStaff = $derived(session.user?.isStaff ?? false);

	async function load() {
		failed = false;
		try {
			const { data } = await api.GET('/api/v1/leagues');
			if (data) leagues = data;
			else if (!session.user) return;
			else failed = true;
		} catch {
			failed = true;
		}
	}

	onMount(load);

	function members(count: number): string {
		return count === 1 ? '1 player' : `${count} players`;
	}
</script>

<svelte:head>
	<title>Leagues - Dartboard</title>
</svelte:head>

<div class="page">
	<div class="head">
		<h1>Leagues</h1>
		{#if !DEMO}<a class="btn btn-main" href={href('/leagues/new')}>New league</a>{/if}
	</div>

	{#if leagues && leagues.length > 0}
		<ul class="rows">
			{#each leagues as league (league.id)}
				<li>
					<span class="name">{league.name}</span>
					{#if league.isManager}<span class="role">You manage this</span>{/if}
					<span class="count num">{members(league.playerIds.length)}</span>
					{#if !DEMO && canEditLeague(league, isStaff)}
						<a class="btn edit" href={href(`/leagues/${league.id}/edit`)}>
							Edit<span class="sr"> {league.name}</span>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if leagues}
		<Notice title="No leagues yet">
			Leagues are optional. You only need one if a group wants standings; quick play works without.
			{#snippet action()}
				<a class="btn" href={href('/leagues/new')}>Create a league</a>
			{/snippet}
		</Notice>
	{:else if failed}
		<Notice title="Could not load leagues">
			The list did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{/if}
</div>

<style>
	.head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin-bottom: var(--space-5);
	}

	.head :global(h1) {
		margin: 0;
	}

	.rows > li {
		flex-wrap: wrap;
	}

	.name {
		flex: 1 1 8rem;
		min-width: 0;
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-weight: 700;
	}

	.role {
		padding: 2px var(--space-3);
		border: 2px solid var(--brass);
		border-radius: var(--radius-round);
		color: var(--brass);
		font-size: 1rem;
		font-weight: 600;
	}

	.count {
		color: var(--muted);
		font-family: var(--font-ui);
	}

	.edit {
		flex: none;
		min-width: 5rem;
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
