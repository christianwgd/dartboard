<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api/default.ts';
	import {
		deleteLeague,
		listPlayers,
		updateLeague,
		type LeagueData,
		type PlayerBasic
	} from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import { canEditLeague } from '#lib/people.ts';
	import { session } from '#lib/session.svelte.ts';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import LeagueForm from '#lib/components/LeagueForm.svelte';
	import Notice from '#lib/components/Notice.svelte';

	const id = $derived(Number(page.params.id));

	let league = $state<LeagueData | null>(null);
	let players = $state<PlayerBasic[] | null>(null);
	let missing = $state(false);
	let failed = $state(false);
	let saved = $state(false);

	const allowed = $derived(league ? canEditLeague(league, session.user?.isStaff ?? false) : false);

	async function load() {
		failed = false;
		missing = false;
		try {
			const [found, list] = await Promise.all([
				api.GET('/api/v1/leagues/{league_id}', { params: { path: { league_id: id } } }),
				listPlayers(false)
			]);
			if (found.response.status === 404) missing = true;
			else if (found.data && list.ok) {
				league = found.data;
				players = list.data;
			} else if (session.user) failed = true;
		} catch {
			failed = true;
		}
	}

	onMount(load);

	async function save(body: { name: string; playerIds: number[]; managerIds: number[] }) {
		saved = false;
		const result = await updateLeague(id, body);
		if (!result.ok) return result.message;
		league = result.data;
		await session.loadLeagues();
		saved = true;
		return null;
	}

	async function remove(): Promise<string | null> {
		const result = await deleteLeague(id);
		if (!result.ok) return result.message;
		const left = (await session.loadLeagues()) ? (session.leagues?.length ?? 0) : 0;
		await goto(href(left > 0 ? '/leagues' : '/profile'));
		return null;
	}
</script>

<svelte:head>
	<title>{league ? `${league.name} - ` : ''}Leagues - Dartboard</title>
</svelte:head>

<div class="page">
	<p class="back"><a href={href('/leagues')}>&larr; Leagues</a></p>

	{#if league && players}
		<h1>{league.name}</h1>
		{#if allowed}
			{#key league.id}
				<LeagueForm
					{players}
					name={league.name}
					playerIds={league.playerIds}
					managerIds={league.managerIds}
					submitLabel="Save"
					onsave={save}
				/>
			{/key}
			<div role="status">
				{#if saved}<p class="ok">Saved.</p>{/if}
			</div>

			<section aria-labelledby="del-h">
				<h2 id="del-h">Delete</h2>
				<p class="hint">
					Matches played in this league stay. They are kept as quick-play matches, without a league.
				</p>
				<ConfirmAction
					label="Delete league"
					question="Delete {league.name}? This cannot be undone."
					confirmLabel="Yes, delete"
					onconfirm={remove}
				/>
			</section>
		{:else}
			<Notice title="Only managers can change this league">
				Ask {league.managerIds.length === 1 ? 'its manager' : 'one of its managers'} or an admin.
			</Notice>
		{/if}
	{:else if missing}
		<Notice title="League not found">
			This league does not exist (any more).
			{#snippet action()}
				<a class="btn" href={href('/leagues')}>Back to leagues</a>
			{/snippet}
		</Notice>
	{:else if failed}
		<Notice title="Could not load the league">
			It did not come through.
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

	.ok {
		margin-top: var(--space-3);
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--sisal);
	}

	section {
		max-width: 30rem;
		margin-top: var(--space-6);
	}

	h2 {
		margin-bottom: var(--space-3);
		font-size: 1.5rem;
	}

	.hint {
		margin-bottom: var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}
</style>
