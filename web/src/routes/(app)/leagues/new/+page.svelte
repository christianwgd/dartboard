<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { createLeague, listPlayers, type PlayerBasic } from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import { session } from '#lib/session.svelte.ts';
	import LeagueForm from '#lib/components/LeagueForm.svelte';
	import Notice from '#lib/components/Notice.svelte';

	let players = $state<PlayerBasic[] | null>(null);
	let failed = $state(false);

	const meId = $derived(session.user?.player?.id);

	async function load() {
		failed = false;
		const result = await listPlayers(false);
		if (result.ok) players = result.data;
		else if (session.user) failed = true;
	}

	onMount(load);

	async function save(body: { name: string; playerIds: number[]; managerIds: number[] }) {
		const result = await createLeague(body);
		if (!result.ok) return result.message;
		await session.loadLeagues();
		await goto(href('/leagues'));
		return null;
	}
</script>

<svelte:head>
	<title>New league - Dartboard</title>
</svelte:head>

<div class="page">
	<p class="back"><a href={href('/leagues')}>&larr; Leagues</a></p>
	<h1>New league</h1>

	{#if players}
		<p class="intro">
			A league keeps standings for a group. You become its manager. Matches still work without one.
		</p>
		<LeagueForm
			{players}
			playerIds={meId ? [meId] : []}
			managerIds={meId ? [meId] : []}
			submitLabel="Create league"
			onsave={save}
		/>
	{:else if failed}
		<Notice title="Could not load players">
			The list did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{/if}
</div>

<style>
	.back a {
		display: inline-flex;
		align-items: center;
		min-height: 56px;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.intro {
		max-width: 34rem;
		margin-bottom: var(--space-5);
		color: var(--muted);
		font-size: 1.125rem;
	}
</style>
