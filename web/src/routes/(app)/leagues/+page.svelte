<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api/default.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { session } from '#lib/session.svelte.ts';
	import Notice from '#lib/components/Notice.svelte';

	type League = components['schemas']['LeagueOut'];

	let leagues = $state<League[] | null>(null);
	let failed = $state(false);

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
	<h1>Leagues</h1>

	{#if leagues && leagues.length > 0}
		<ul class="rows">
			{#each leagues as league (league.id)}
				<li>
					<span class="name">{league.name}</span>
					{#if league.isManager}<span class="role">You manage this</span>{/if}
					<span class="count num">{members(league.playerIds.length)}</span>
				</li>
			{/each}
		</ul>
	{:else if leagues}
		<Notice title="No leagues yet">
			Leagues are optional. You only need one if a group wants standings; quick play works without.
			An admin creates leagues for now.
			{#snippet action()}
				{#if session.user?.isStaff}
					<a class="btn" href="/admin/player/league/add/" data-sveltekit-reload>Add a league</a>
				{/if}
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
	.name {
		flex: 1 1 auto;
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
</style>
