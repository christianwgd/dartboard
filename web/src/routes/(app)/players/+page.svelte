<script lang="ts">
	import { DEMO } from '#lib/demo/flag.ts';
	import { onMount } from 'svelte';
	import { listPlayers, type PlayerBasic, type PlayerDetail } from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import { splitByActive } from '#lib/people.ts';
	import { session } from '#lib/session.svelte.ts';
	import AddPlayerForm from '#lib/components/AddPlayerForm.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Notice from '#lib/components/Notice.svelte';

	let players = $state<PlayerBasic[] | null>(null);
	let failed = $state(false);
	let adding = $state(false);
	let justAdded = $state<string | null>(null);

	const isStaff = $derived(session.user?.isStaff ?? false);
	const myId = $derived(session.user?.player?.id);
	const groups = $derived(splitByActive(players ?? []));

	async function load() {
		failed = false;
		const result = await listPlayers(isStaff);
		if (result.ok) players = result.data;
		else if (session.user) failed = true; // signed out: the shell is already redirecting
	}

	onMount(load);

	function added(player: PlayerDetail) {
		players = [...(players ?? []), player].sort((a, b) =>
			a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
		);
		justAdded = player.displayName;
		adding = false;
	}
</script>

<svelte:head>
	<title>Players - Dartboard</title>
</svelte:head>

<div class="page">
	<div class="head">
		<h1>Players</h1>
		{#if !adding}
			<button
				type="button"
				class="btn btn-main"
				onclick={() => {
					adding = true;
					justAdded = null;
				}}
			>
				Add player
			</button>
		{/if}
	</div>

	{#if adding}
		<div class="add">
			<AddPlayerForm canSignIn={isStaff} onadded={added} oncancel={() => (adding = false)} />
		</div>
	{/if}
	<div role="status">
		{#if justAdded}<p class="ok">{justAdded} was added.</p>{/if}
	</div>

	{#if players && groups.active.length > 0}
		<ul class="rows">
			{#each groups.active as player (player.id)}
				<li>
					<a class="row" href={href(`/stats?player=${player.id}`)}>
						<Avatar name={player.displayName} url={player.avatarUrl} size={48} />
						<span class="name">{player.displayName}</span>
						{#if player.id === myId}<span class="you">You</span>{/if}
						<span class="go" aria-hidden="true">Stats</span>
					</a>
					{#if !DEMO}
						<a class="btn edit" href={href(`/players/${player.id}/edit`)}>
							Edit<span class="sr"> {player.displayName}</span>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if players && groups.inactive.length === 0}
		<Notice title="No players yet">Add the first player to get started.</Notice>
	{:else if failed}
		<Notice title="Could not load players">
			The list did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{/if}

	{#if groups.inactive.length > 0}
		<h2>Deactivated</h2>
		<p class="hint">They cannot sign in and are hidden when picking players. Their matches stay.</p>
		<ul class="rows">
			{#each groups.inactive as player (player.id)}
				<li class="off">
					<Avatar name={player.displayName} url={player.avatarUrl} size={48} />
					<span class="name">{player.displayName}</span>
					<a class="btn edit" href={href(`/players/${player.id}/edit`)}>
						Edit<span class="sr"> {player.displayName}</span>
					</a>
				</li>
			{/each}
		</ul>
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

	.add {
		margin-bottom: var(--space-5);
	}

	.ok {
		margin-bottom: var(--space-4);
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--sisal);
	}

	h2 {
		margin: var(--space-6) 0 var(--space-2);
		font-size: 1.5rem;
	}

	.hint {
		margin-bottom: var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.rows > li {
		padding-top: 0;
		padding-bottom: 0;
	}

	.row {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--space-4);
		min-height: 72px;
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

	.off .name {
		color: var(--muted);
	}

	.you {
		padding: 2px var(--space-3);
		border: 2px solid var(--brass);
		border-radius: var(--radius-round);
		color: var(--brass);
		font-size: 1rem;
		font-weight: 600;
	}

	.edit {
		flex: none;
		min-width: 5rem;
	}

	@media (max-width: 480px) {
		.go {
			display: none;
		}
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
