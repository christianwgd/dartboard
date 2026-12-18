<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api/default.ts';
	import { href } from '#lib/base.ts';
	import type { Player } from '#lib/session.svelte.ts';
	import { session } from '#lib/session.svelte.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import Notice from '#lib/components/Notice.svelte';

	let players = $state<Player[] | null>(null);
	let failed = $state(false);

	async function load() {
		failed = false;
		try {
			const { data } = await api.GET('/api/v1/players');
			if (data) players = data;
			else if (!session.user)
				return; // signed out: the shell is already redirecting
			else failed = true;
		} catch {
			failed = true;
		}
	}

	onMount(load);

	const myId = $derived(session.user?.player?.id);
</script>

<svelte:head>
	<title>Players - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Players</h1>

	{#if players && players.length > 0}
		<ul class="rows">
			{#each players as player (player.id)}
				<li>
					<a class="row" href={href(`/stats?player=${player.id}`)}>
						<Avatar name={player.displayName} url={player.avatarUrl} size={48} />
						<span class="name">{player.displayName}</span>
						{#if player.id === myId}<span class="you">You</span>{/if}
						<span class="go" aria-hidden="true">Stats</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else if players}
		<Notice title="No players yet">
			Players are added by an admin for now.
			{#snippet action()}
				{#if session.user?.isStaff}
					<a class="btn" href="/admin/player/player/add/" data-sveltekit-reload>Add a player</a>
				{/if}
			{/snippet}
		</Notice>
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
	.rows > li {
		padding: 0;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: 100%;
		min-height: 72px;
		padding: var(--space-3) var(--space-2);
		color: inherit;
		text-decoration: none;
	}

	.row:active {
		background: var(--slate-2);
	}

	.go {
		flex: none;
		color: var(--muted);
		font-size: 1rem;
	}

	.name {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
	}

	.you {
		padding: 2px var(--space-3);
		border: 2px solid var(--brass);
		border-radius: var(--radius-round);
		color: var(--brass);
		font-size: 1rem;
		font-weight: 600;
	}
</style>
