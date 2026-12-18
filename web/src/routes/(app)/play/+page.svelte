<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { api } from '#lib/api/default.ts';
	import { createMatch } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import { session, type Player } from '#lib/session.svelte.ts';
	import {
		MAX_LEGS,
		MAX_PLAYERS,
		MAX_SETS,
		defaultSetup,
		initialOrder,
		move,
		nonMembers,
		problem,
		restore,
		save,
		shuffle,
		toBody,
		toggle
	} from '#lib/setup.ts';

	let players = $state<Player[] | null>(null);
	let loadFailed = $state(false);
	let setup = $state(defaultSetup());
	let ready = $state(false);
	let starting = $state(false);
	let startError = $state<string | null>(null);
	let moreRules = $state(false);

	const meId = $derived(session.user?.player?.id);
	const leagues = $derived(session.leagues ?? []);
	const league = $derived(leagues.find((l) => l.id === setup.leagueId) ?? null);
	const byId = $derived(new Map((players ?? []).map((p) => [p.id, p])));
	const lacking = $derived(problem(setup, league, players ?? []));
	const outsiders = $derived(nonMembers(setup.order, league));

	async function load() {
		loadFailed = false;
		try {
			const { data } = await api.GET('/api/v1/players');
			if (data) {
				players = data;
				const remembered = restore();
				remembered.order = initialOrder(
					remembered.order,
					data.map((p) => p.id),
					meId
				);
				setup = remembered;
				ready = true;
			} else if (session.user) loadFailed = true;
		} catch {
			loadFailed = true;
		}
	}

	onMount(load);

	// A remembered league that no longer exists, or that the player cannot see, is dropped.
	$effect(() => {
		if (session.leagues && setup.leagueId !== null && !league) setup.leagueId = null;
	});

	// A new choice makes an old failure message stale.
	$effect(() => {
		void JSON.stringify(setup);
		startError = null;
	});

	// Remember every change for next time.
	$effect(() => {
		if (ready) save($state.snapshot(setup));
	});

	const summary = $derived.by(() => {
		if (setup.order.length === 0) return 'Pick at least one player.';
		const names = setup.order.map((id) => byId.get(id)?.displayName ?? 'Player').join(', ');
		const target = setup.playSets
			? `first to ${setup.setsToWin} ${setup.setsToWin === 1 ? 'set' : 'sets'}`
			: `first to ${setup.legsToWin} ${setup.legsToWin === 1 ? 'leg' : 'legs'}`;
		const out = { double: 'double out', straight: 'straight out', master: 'master out' }[
			setup.outRule
		];
		return `${names}. ${setup.start}, ${target}, ${out}.`;
	});

	function position(id: number): number {
		return setup.order.indexOf(id) + 1;
	}

	function ordinal(n: number): string {
		return ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
	}

	async function start() {
		if (lacking || starting) return;
		starting = true;
		startError = null;
		const result = await createMatch(toBody($state.snapshot(setup)));
		if (!result.ok) {
			startError = result.message;
			starting = false;
			return;
		}
		try {
			await goto(href(`/match/${result.data.id}`));
		} finally {
			// Free the button if the navigation fails or is cancelled.
			starting = false;
		}
	}
</script>

<svelte:head>
	<title>Quick play - Dartboard</title>
</svelte:head>

<div class="wrap">
	<h1>Set up a match</h1>

	{#if players && players.length === 0}
		<Notice title="No players yet">
			A match needs at least one player. Players are added by an admin for now.
		</Notice>
	{:else if loadFailed}
		<Notice title="Could not load players">
			The list did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{:else if players}
		<div class="cols">
			<section class="who" aria-labelledby="who-h">
				<h2 id="who-h">Who is playing</h2>
				<p class="hint">Tap players in the order they throw. Up to {MAX_PLAYERS}.</p>

				<ul class="chips">
					{#each players as player (player.id)}
						{@const place = position(player.id)}
						{@const out = league !== null && !league.playerIds.includes(player.id)}
						<li>
							<button
								type="button"
								class="chip"
								class:on={place > 0}
								aria-pressed={place > 0}
								disabled={place === 0 && setup.order.length >= MAX_PLAYERS}
								onclick={() => (setup.order = toggle(setup.order, player.id))}
							>
								<Avatar name={player.displayName} url={player.avatarUrl} size={40} />
								<span class="label">
									<span class="name">{player.displayName}</span>
									{#if player.id === meId}<span class="sub">You</span>{/if}
									{#if out && place > 0}<span class="sub warn">Not in this league</span>{/if}
								</span>
								<span class="order num" aria-hidden={place === 0}>
									{#if place > 0}{place}{/if}
								</span>
								{#if place > 0}<span class="sr">, throws {ordinal(place)}</span>{/if}
							</button>
						</li>
					{/each}
				</ul>

				{#if setup.order.length > 1}
					<div class="order-head">
						<h3>Throwing order</h3>
						<button
							type="button"
							class="btn small"
							onclick={() => (setup.order = shuffle(setup.order))}
						>
							Shuffle order
						</button>
					</div>
					<ol class="order-list">
						{#each setup.order as id, i (id)}
							<li>
								<span class="num n">{i + 1}</span>
								<span class="nm">{byId.get(id)?.displayName ?? 'Player'}</span>
								<button
									type="button"
									class="nudge"
									aria-label="Throw earlier: {byId.get(id)?.displayName}"
									disabled={i === 0}
									onclick={() => (setup.order = move(setup.order, id, -1))}
								>
									<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
										<path d="M6 15l6-6 6 6" />
									</svg>
								</button>
								<button
									type="button"
									class="nudge"
									aria-label="Throw later: {byId.get(id)?.displayName}"
									disabled={i === setup.order.length - 1}
									onclick={() => (setup.order = move(setup.order, id, 1))}
								>
									<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
										<path d="M6 9l6 6 6-6" />
									</svg>
								</button>
							</li>
						{/each}
					</ol>
				{/if}
			</section>

			<section class="rules" aria-label="Rules">
				<Segmented
					legend="Game"
					name="start"
					options={[
						{ value: 301, label: '301' },
						{ value: 501, label: '501' },
						{ value: 701, label: '701' }
					]}
					bind:value={setup.start}
				/>

				<div class="group">
					<span class="gl" id="legs-l">Legs</span>
					<div class="stepper-row">
						<span class="first">First to</span>
						<Stepper
							label="First to how many legs"
							unit="leg"
							min={1}
							max={MAX_LEGS}
							bind:value={setup.legsToWin}
						/>
					</div>
				</div>

				<div class="group">
					<label class="switch">
						<input type="checkbox" role="switch" bind:checked={setup.playSets} />
						<span class="track" aria-hidden="true"><span class="thumb"></span></span>
						<span class="sw-text">Play sets</span>
					</label>
					{#if setup.playSets}
						<div class="stepper-row">
							<span class="first">First to</span>
							<Stepper
								label="First to how many sets"
								unit="set"
								min={1}
								max={MAX_SETS}
								bind:value={setup.setsToWin}
							/>
						</div>
					{/if}
				</div>

				<Segmented
					legend="Finish"
					name="out"
					options={[
						{ value: 'double', label: 'Double out' },
						{ value: 'straight', label: 'Straight out' },
						{ value: 'master', label: 'Master out' }
					]}
					bind:value={setup.outRule}
				/>

				<div>
					<button
						type="button"
						class="more"
						aria-expanded={moreRules}
						aria-controls="more-rules"
						onclick={() => (moreRules = !moreRules)}
					>
						<svg
							class:open={moreRules}
							viewBox="0 0 24 24"
							width="20"
							height="20"
							aria-hidden="true"
						>
							<path d="M9 6l6 6-6 6" />
						</svg>
						More rules
						{#if !moreRules && setup.inRule === 'double'}<span class="sub">Double in</span>{/if}
					</button>
					{#if moreRules}
						<div id="more-rules" class="more-body">
							<Segmented
								legend="Start"
								name="in"
								options={[
									{ value: 'straight', label: 'Straight in' },
									{ value: 'double', label: 'Double in' }
								]}
								bind:value={setup.inRule}
							/>
						</div>
					{/if}
				</div>

				{#if leagues.length > 0}
					<fieldset class="league">
						<legend>League</legend>
						<label class="opt">
							<input
								type="radio"
								name="league"
								checked={setup.leagueId === null}
								onchange={() => (setup.leagueId = null)}
							/>
							<span>No league (quick play)</span>
						</label>
						{#each leagues as l (l.id)}
							<label class="opt">
								<input
									type="radio"
									name="league"
									checked={setup.leagueId === l.id}
									onchange={() => (setup.leagueId = l.id)}
								/>
								<span>{l.name}</span>
							</label>
						{/each}
						{#if league && outsiders.length === 0}
							<p class="note">
								Only players in {league.name} can play this match.
							</p>
						{/if}
					</fieldset>
				{/if}
			</section>
		</div>
		<div class="bar">
			<p class="summary" aria-live="polite">{summary}</p>
			<div class="bar-end">
				{#if startError}<p class="error" role="alert">{startError}</p>{/if}
				{#if lacking && setup.order.length > 0}<p class="error" role="alert">{lacking}</p>{/if}
				<button
					type="button"
					class="btn btn-main start"
					disabled={lacking !== null || starting}
					onclick={start}
				>
					{starting ? 'Starting...' : 'Start match'}
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.wrap {
		width: 100%;
		max-width: 76rem;
		margin: 0 auto;
		padding: var(--space-5) var(--space-5) var(--space-6);
	}

	h1 {
		margin-bottom: var(--space-5);
		font-size: clamp(2rem, 4vw, 2.75rem);
		letter-spacing: -0.02em;
	}

	h2 {
		font-size: 1.5rem;
	}

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: var(--space-6);
		align-items: start;
	}

	@media (max-width: 860px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-5);
		}
	}

	.hint {
		margin: var(--space-2) 0 var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	/* Players */
	.chips {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (max-width: 520px) {
		.chips {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.chip {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: 64px;
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
		border: 2px solid var(--line);
		border-radius: var(--radius-round);
		background: transparent;
		text-align: left;
		cursor: pointer;
	}

	.chip.on {
		border-color: var(--brass);
		background: var(--slate-2);
	}

	.chip[disabled] {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.label {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.15;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.25rem;
		font-weight: 600;
	}

	.sub {
		color: var(--muted);
		font-size: 0.9375rem;
	}

	.sub.warn {
		color: var(--flight);
		font-weight: 600;
	}

	.order {
		flex: none;
		width: 36px;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-round);
		font-size: 1.25rem;
		font-weight: 700;
	}

	.chip.on .order {
		background: var(--brass);
		color: var(--slate);
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	.order-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		margin: var(--space-5) 0 var(--space-2);
	}

	h3 {
		font-size: 1.25rem;
	}

	.btn.small {
		min-height: 48px;
		padding: 0 var(--space-4);
		font-size: 1rem;
	}

	.order-list {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--line);
	}

	.order-list li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		border-bottom: 1px solid var(--line);
	}

	.n {
		width: 2ch;
		color: var(--brass);
		font-size: 1.5rem;
		font-weight: 700;
	}

	.nm {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.1875rem;
	}

	.nudge {
		width: 56px;
		height: 52px;
		padding: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: transparent;
		cursor: pointer;
	}

	.nudge svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.nudge[disabled] {
		opacity: 0.35;
		cursor: not-allowed;
	}

	.nudge:active:not([disabled]) {
		background: var(--slate-2);
	}

	/* Rules */
	.rules {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.gl {
		display: block;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.stepper-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.first {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.group {
		display: flex;
		flex-direction: column;
	}

	.switch {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		margin-bottom: var(--space-2);
		cursor: pointer;
		align-self: flex-start;
	}

	.switch input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.track {
		flex: none;
		width: 64px;
		height: 36px;
		padding: 3px;
		border: 2px solid var(--line);
		border-radius: var(--radius-round);
		transition: background-color 0.12s;
	}

	.thumb {
		display: block;
		width: 26px;
		height: 26px;
		border-radius: var(--radius-round);
		background: var(--muted);
		transition: transform 0.12s;
	}

	.switch input:checked + .track {
		border-color: var(--brass);
		background: var(--brass);
	}

	.switch input:checked + .track .thumb {
		transform: translateX(28px);
		background: var(--slate);
	}

	.switch input:focus-visible + .track {
		outline: 3px solid var(--brass);
		outline-offset: 3px;
	}

	.sw-text {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 56px;
		padding: 0;
		border: 0;
		background: transparent;
		font-size: 1.125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.more svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform 0.12s;
	}

	.more svg.open {
		transform: rotate(90deg);
	}

	.more .sub {
		margin-left: var(--space-2);
		font-weight: 400;
	}

	.more-body {
		margin-top: var(--space-2);
	}

	.league {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.league legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.opt {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		font-size: 1.1875rem;
		cursor: pointer;
	}

	.opt input {
		flex: none;
		width: 28px;
		height: 28px;
		margin: 0;
		accent-color: var(--brass);
	}

	.note {
		margin-top: var(--space-2);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.bar {
		position: sticky;
		bottom: calc(65px + env(safe-area-inset-bottom));
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-5);
		margin-top: var(--space-5);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--line);
		background: var(--slate);
	}

	.summary {
		flex: 1 1 16rem;
		min-width: 0;
		color: var(--muted);
		font-size: 1.125rem;
	}

	.bar-end {
		flex: 0 1 28rem;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.start {
		min-height: 72px;
		font-family: var(--font-display);
		font-size: 1.625rem;
	}
</style>
