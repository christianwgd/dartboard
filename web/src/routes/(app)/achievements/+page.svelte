<script lang="ts">
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { groups, nextUp, progress, tally, type Achievement } from '#lib/achievements.ts';
	import { playerAchievements } from '#lib/api/achievements.ts';
	import { listPlayers, type PlayerBasic } from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import AchievementSheet from '#lib/components/AchievementSheet.svelte';
	import Medal from '#lib/components/Medal.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { session } from '#lib/session.svelte.ts';

	const params = page.url.searchParams;
	let players = $state.raw<PlayerBasic[] | null>(null);
	let playerId = $state<number | null>(Number(params.get('player')) || null);
	let list = $state.raw<Achievement[] | null>(null);
	let shownKey = $state<string | null>(params.get('show'));
	let failed = $state(false);

	const player = $derived(players?.find((p) => p.id === playerId) ?? null);
	const me = $derived(playerId !== null && playerId === session.user?.player?.id);
	const sum = $derived(list ? tally(list) : null);
	const close = $derived(list ? nextUp(list, 3) : []);
	const shown = $derived(list?.find((a) => a.key === shownKey) ?? null);

	async function load() {
		failed = false;
		const result = await listPlayers(false);
		if (!result.ok) {
			failed = Boolean(session.user);
			return;
		}
		players = result.data;
		if (!players.some((p) => p.id === playerId)) {
			const mine = session.user?.player?.id;
			playerId = players.find((p) => p.id === mine)?.id ?? players[0]?.id ?? null;
		}
	}

	onMount(load);

	let loadId = 0;
	$effect(() => {
		const id = playerId;
		if (id === null || !players) return;
		const mine = ++loadId;
		void playerAchievements(id).then((data) => {
			if (mine !== loadId) return;
			if (data) list = data;
			failed = !data && Boolean(session.user);
		});
		replaceState(href(`/achievements?player=${id}`), {});
	});
</script>

<svelte:head>
	<title>Achievements - Dartboard</title>
</svelte:head>

{#snippet tile(a: Achievement)}
	{@const p = progress(a)}
	<button
		type="button"
		class="tile"
		class:locked={a.level === 0}
		onclick={() => (shownKey = a.key)}
	>
		<Medal
			glyph={a.glyph}
			group={a.group}
			level={a.level}
			levels={a.goals.length}
			share={p.share}
			size="84px"
		/>
		<span class="words">
			<b>{a.name}</b>
			<span class="goal">{p.goal}</span>
			{#if p.text}<span class="at num">{p.text}</span>{/if}
		</span>
	</button>
{/snippet}

<div class="page">
	<div class="head">
		<h1>Achievements</h1>
		{#if players && players.length > 0}
			<label class="pick">
				<span>Player</span>
				<select bind:value={playerId}>
					{#each players as p (p.id)}
						<option value={p.id}>{p.displayName}</option>
					{/each}
				</select>
			</label>
		{/if}
	</div>

	{#if failed}
		<Notice title="Could not load the achievements">
			They did not come through.
			{#snippet action()}
				<a class="btn" href={href('/achievements')} data-sveltekit-reload>Try again</a>
			{/snippet}
		</Notice>
	{:else if players && players.length === 0}
		<Notice title="No players yet">Achievements appear here once players have thrown darts.</Notice>
	{:else if list && sum}
		<div class="sum">
			<p class="count score"><b>{sum.reached}</b> of {sum.all}</p>
			<div class="bar" aria-hidden="true">
				<span style:transform="scaleX({sum.levels / sum.allLevels})"></span>
			</div>
			<p class="muted">{sum.levels} of {sum.allLevels} levels</p>
		</div>

		{#if sum.reached === 0}
			<p class="intro">
				{me ? 'You have' : `${player?.displayName ?? 'This player'} has`} none yet. Finish a match and
				the first ones are there.
			</p>
		{:else if close.length > 0}
			<section aria-labelledby="close">
				<h2 id="close">Next up</h2>
				<div class="tiles">
					{#each close as a (a.key)}{@render tile(a)}{/each}
				</div>
			</section>
		{/if}

		{#each groups(list) as group (group.name)}
			<section aria-label={group.name}>
				<h2>{group.name}</h2>
				<div class="tiles">
					{#each group.items as a (a.key)}{@render tile(a)}{/each}
				</div>
			</section>
		{/each}
	{/if}
</div>

{#if shown && players}
	<AchievementSheet
		achievement={shown}
		{players}
		playerId={playerId ?? 0}
		onclose={() => (shownKey = null)}
	/>
{/if}

<style>
	.head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin-bottom: var(--space-5);
	}

	h1 {
		font-size: clamp(2.25rem, 5vw, 3.25rem);
		letter-spacing: -0.02em;
	}

	.pick {
		flex: 0 1 16rem;
		min-width: 0;
	}

	@media (max-width: 600px) {
		.pick {
			flex: 1 1 100%;
		}
	}

	.pick span {
		display: block;
		margin-bottom: var(--space-2);
		font-weight: 600;
	}

	.pick select {
		width: 100%;
		min-height: 56px;
		padding: 0 44px 0 var(--space-4);
		border: 2px solid var(--line);
		font: inherit;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.sum {
		max-width: 40rem;
		margin-bottom: var(--space-6);
	}

	.count {
		color: var(--muted);
		font-size: 1.75rem;
		font-weight: 700;
		line-height: 1.1;
	}

	.count b {
		color: var(--chalk);
		font-size: 3.5rem;
		font-weight: 800;
		letter-spacing: -0.03em;
	}

	.bar {
		height: 10px;
		margin: var(--space-3) 0 var(--space-2);
		overflow: hidden;
		border-radius: 2px;
		background: var(--line);
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--setup);
		transform-origin: 0 0;
		transition: transform 500ms cubic-bezier(0.2, 0.7, 0.2, 1);
	}

	.muted {
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.intro {
		max-width: 34rem;
		font-size: 1.125rem;
	}

	section {
		margin-top: var(--space-6);
	}

	h2 {
		margin-bottom: var(--space-3);
		font-size: 1.5rem;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
		gap: 0 var(--space-5);
		border-top: 1px solid var(--line);
	}

	.tile {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		min-width: 0;
		min-height: 116px;
		padding: var(--space-3) 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: transparent;
		text-align: left;
		cursor: pointer;
	}

	.tile:active {
		background: var(--slate-2);
	}

	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}

	.words b {
		font-size: 1.1875rem;
		font-weight: 700;
	}

	.goal {
		color: var(--muted);
		font-size: 1rem;
	}

	.at {
		margin-top: 2px;
		font-size: 1.0625rem;
		font-weight: 600;
	}

	.locked b {
		color: var(--muted);
	}
</style>
