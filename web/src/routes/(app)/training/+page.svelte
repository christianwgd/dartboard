<script lang="ts">
	import type { Component } from 'svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { api } from '#lib/api/default.ts';
	import { href } from '#lib/base.ts';
	import NumberRates from '#lib/components/NumberRates.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import {
		drawFinishes,
		FINISHES,
		progress,
		variantOf,
		type Drill,
		type DrillName,
		type Level,
		type Ring
	} from '#lib/engine/training.ts';
	import { plainDate } from '#lib/matchview.ts';
	import { session, type Player } from '#lib/session.svelte.ts';
	import { chartData } from '#lib/statsview.ts';
	import { outbox } from '#lib/training/outbox.svelte.ts';
	import { newRun } from '#lib/training/run.svelte.ts';
	import {
		savedRun,
		saveRun,
		saveTrainee,
		trainee,
		type SavedRun,
		type Trainee
	} from '#lib/training/saved.ts';
	import {
		ABOUT,
		bestOf,
		DRILLS,
		fieldLabel,
		outAt,
		LEVELS,
		RINGS,
		sameGame,
		title,
		weakDouble,
		type Training
	} from '#lib/training/view.ts';

	const NUMBERS = [...Array.from({ length: 20 }, (_, i) => 20 - i), 25];
	const SHOWN = 5;

	const here = trainee();
	let players = $state.raw<Player[]>([]);
	let playerId = $state<number | null>(here?.id ?? null);
	let training = $state.raw<Training | null>(null);
	let failed = $state(false);
	let name = $state<DrillName>('bobs27');
	let level = $state<Level>('40');
	let target = $state(20);
	let ring = $state<Ring>('treble');
	let open = $state.raw<SavedRun | null>(null);
	let deleting = $state<string | null>(null);
	let problem = $state('');
	let Chart = $state<Component<{
		data: ReturnType<typeof chartData>;
		label: string;
		format: (value: number) => string;
	}> | null>(null);

	// The bull has no treble.
	let rings = $derived(target === 25 ? RINGS.filter((r) => r.value !== 'treble') : RINGS);
	let part = $derived<Ring>(target === 25 && ring === 'treble' ? 'double' : ring);
	let variant = $derived(
		name === 'number'
			? variantOf({ name, target, ring: part })
			: name === 'checkout'
				? variantOf({ name, level, finishes: [] })
				: ''
	);
	let player = $derived.by<Trainee | null>(() => {
		const found = players.find((p) => p.id === playerId);
		if (!found) return here?.id === playerId ? here : null;
		return {
			id: found.id,
			name: found.displayName,
			favouriteDouble: found.favouriteDouble ?? null
		};
	});
	let sessions = $derived(sameGame(training?.sessions ?? [], name, variant));
	let best = $derived(bestOf(sessions));
	let chart = $derived(
		chartData([...sessions].reverse().map((s) => ({ t: s.finishedAt, value: s.score, n: 1 })))
	);
	let weak = $derived(weakDouble(training?.doubles ?? []));

	async function load(id: number) {
		try {
			// What was just played counts too.
			await outbox.flush();
			const { data } = await api.GET('/api/v1/training/players/{player_id}', {
				params: { path: { player_id: id } }
			});
			if (id !== playerId) return;
			training = data ?? null;
			failed = !data;
		} catch {
			if (id === playerId) failed = true;
		}
	}

	onMount(() => {
		const run = savedRun();
		if (!run) return;
		if (!run.finishedAt && run.darts.length > 0) open = run;
		// Back to the game that was played last.
		name = run.drill.name;
		if (run.drill.name === 'checkout') level = run.drill.level;
		if (run.drill.name === 'number') ({ target, ring } = run.drill);
	});

	// Runs again when the connection is back.
	$effect(() => {
		if (session.status !== 'in') return;
		const mine = session.user?.player?.id;
		void api
			.GET('/api/v1/players')
			.then(({ data }) => {
				if (!data) return;
				players = data;
				if (!data.some((p) => p.id === playerId)) {
					playerId = data.find((p) => p.id === mine)?.id ?? data[0]?.id ?? null;
				}
			})
			.catch(() => (failed = true));
	});

	$effect(() => {
		if (session.status !== 'in' || playerId === null) return;
		training = null;
		void load(playerId);
	});

	$effect(() => {
		if (player) saveTrainee(player);
	});

	$effect(() => {
		if (!Chart && chart.xs.length >= 2) {
			void import('#lib/components/TrendChart.svelte').then((m) => (Chart = m.default));
		}
	});

	function drill(): Drill {
		if (name === 'bobs27') return { name };
		if (name === 'checkout') return { name, level, finishes: drawFinishes(level) };
		return { name, target, ring: part };
	}

	async function start() {
		if (!player) return;
		saveRun(newRun(player, drill(), best));
		await goto(href('/training/run'));
	}

	function practise(number: number) {
		name = 'number';
		target = number;
		ring = 'double';
	}

	async function remove(id: string) {
		if (deleting !== id) {
			deleting = id;
			return;
		}
		deleting = null;
		problem = '';
		try {
			const { response } = await api.DELETE('/api/v1/training/sessions/{session_id}', {
				params: { path: { session_id: id } }
			});
			if (response.ok && playerId !== null) return await load(playerId);
		} catch {
			// Said below.
		}
		problem = 'Could not delete it. Try again.';
	}

	const whole = (value: number) => String(Math.round(value));
</script>

<svelte:head>
	<title>Training - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Training</h1>

	{#if open}
		<a class="btn resume" href={href('/training/run')}>
			<span class="resume-title">Carry on</span>
			<span>
				{title(open.drill.name, variantOf(open.drill))}, {open.player.name},
				{progress(open.drill, open.darts).thrown} darts thrown
			</span>
		</a>
	{/if}

	{#if weak}
		<p class="hint">
			<span>
				{fieldLabel(`D${weak.number}`)} is your weak spot: {weak.hits} of {weak.darts} darts hit in matches.
			</span>
			<button class="btn" type="button" onclick={() => practise(weak.number)}>
				Practise {fieldLabel(`D${weak.number}`)}
			</button>
		</p>
	{/if}

	<div class="controls">
		{#if players.length > 1}
			<label class="pick">
				<span>Player</span>
				<select bind:value={playerId}>
					{#each players as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
				</select>
			</label>
		{/if}
		<div class="game">
			<Segmented legend="Training game" name="drill" options={DRILLS} bind:value={name} />
		</div>
	</div>

	<p class="about">{ABOUT[name]}</p>

	{#if name === 'checkout'}
		<div class="option">
			<Segmented legend="Finishes" name="level" options={LEVELS} bind:value={level} />
		</div>
	{:else if name === 'number'}
		<div class="controls">
			<label class="pick">
				<span>Number</span>
				<select bind:value={target}>
					{#each NUMBERS as n (n)}<option value={n}>{n === 25 ? 'Bull' : n}</option>{/each}
				</select>
			</label>
			<div class="game">
				<Segmented
					legend="What counts"
					name="ring"
					options={rings}
					bind:value={() => part, (value) => (ring = value)}
				/>
			</div>
		</div>
	{/if}

	<button class="btn btn-main start" type="button" disabled={!player} onclick={start}>
		Start {title(name, variant)}
	</button>
	{#if outbox.waiting > 0}
		<p class="note" role="status">
			{outbox.waiting === 1 ? 'One game is' : `${outbox.waiting} games are`} kept on this device and sent
			once the server is back.
		</p>
	{/if}

	{#if session.status !== 'in'}
		<p class="note">
			There is no connection. You can train anyway; your progress shows once it is back.
		</p>
	{:else if failed}
		<p class="error" role="status">Your progress could not be loaded.</p>
	{:else if training}
		<section aria-labelledby="progress">
			<h2 id="progress">Progress in {title(name, variant)}</h2>
			{#if sessions.length === 0}
				<p class="muted">Nothing yet. Your first result shows up here.</p>
			{:else}
				<dl>
					<div>
						<dt>Best</dt>
						<dd class="num">{best}</dd>
					</div>
					<div>
						<dt>Last</dt>
						<dd class="num">{sessions[0].score}</dd>
					</div>
					<div>
						<dt>Played</dt>
						<dd class="num">{sessions.length}</dd>
					</div>
				</dl>
				{#if chart.xs.length >= 2 && Chart}
					<Chart data={chart} label="Score per game" format={whole} />
					<p class="note">One dot per game, the line is the average of the last 5.</p>
				{/if}
				<ul class="rows">
					{#each sessions.slice(0, SHOWN) as s (s.id)}
						<li>
							<span class="num value">
								{s.score}{#if name === 'checkout'}<small> of {FINISHES}</small>{/if}
							</span>
							<span class="when">
								{plainDate(s.finishedAt)}{#if name === 'bobs27' && s.score === 0}, out at {outAt(
										s.score,
										s.darts
									)}{/if}
							</span>
							{#if s.canDelete}
								<button
									class="delete"
									class:sure={deleting === s.id}
									type="button"
									onclick={() => remove(s.id)}
								>
									{deleting === s.id ? 'Delete for good?' : 'Delete'}
								</button>
							{/if}
						</li>
					{/each}
				</ul>
				{#if problem}<p class="error" role="alert">{problem}</p>{/if}
			{/if}
		</section>

		{#if training.doubles.length > 0}
			<section aria-labelledby="doubles">
				<h2 id="doubles">Your doubles in X01 matches</h2>
				<NumberRates numbers={training.doubles} doubles />
				<p class="note">
					Darts thrown when that double would have won the leg. Training does not count here, and
					never changes your statistics.
				</p>
			</section>
		{/if}
	{:else}
		<p class="muted" aria-live="polite">Loading...</p>
	{/if}
</div>

<style>
	.resume {
		flex-direction: column;
		align-items: flex-start;
		width: 100%;
		margin-bottom: var(--space-5);
		padding: var(--space-3) var(--space-5);
		text-align: left;
	}

	.resume-title {
		font-family: var(--font-display);
		font-size: 1.5rem;
		line-height: 1.2;
	}

	.hint {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-5);
		margin-bottom: var(--space-5);
		padding: var(--space-2) 0 var(--space-2) var(--space-4);
		border-left: 4px solid var(--brass);
		font-size: 1.125rem;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-4);
		margin-bottom: var(--space-4);
	}

	.pick {
		display: block;
		flex: 1 1 9rem;
		min-width: 0;
	}

	.pick > span {
		display: block;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	select {
		display: block;
		width: 100%;
		/* The same as the switches next to it. */
		height: 64px;
		padding: 0 44px 0 var(--space-4);
		border: 2px solid var(--line);
		font-family: var(--font-display);
		font-size: clamp(1.0625rem, 4.6vw, 1.375rem);
		font-weight: 600;
	}

	select:focus {
		border-color: var(--brass);
	}

	.game {
		flex: 3 1 19rem;
		min-width: 0;
	}

	.about {
		max-width: 42rem;
		margin-bottom: var(--space-5);
		color: var(--muted);
		font-size: 1.125rem;
	}

	.option {
		margin-bottom: var(--space-4);
	}

	.start {
		width: 100%;
		min-height: 72px;
		margin-top: var(--space-2);
		font-family: var(--font-display);
		font-size: 1.5rem;
	}

	section {
		margin-top: var(--space-6);
	}

	h2 {
		margin-bottom: var(--space-4);
		font-size: 1.5rem;
	}

	dl {
		display: flex;
		gap: var(--space-6);
		margin: 0 0 var(--space-4);
	}

	dt {
		color: var(--muted);
		font-size: 1.125rem;
		font-weight: 600;
	}

	dd {
		margin: 0;
		font-size: clamp(2.25rem, 7vw, 3.5rem);
		font-weight: 700;
		line-height: 1.05;
	}

	.rows {
		margin-top: var(--space-4);
	}

	.rows > li {
		min-height: 60px;
	}

	.value {
		font-weight: 700;
	}

	small {
		color: var(--muted);
		font-weight: 500;
	}

	.when {
		flex: 1 1 auto;
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.delete {
		min-height: 44px;
		padding: 0 var(--space-2);
		border: 0;
		background: none;
		color: var(--muted);
		font-size: 1rem;
		font-weight: 600;
		cursor: pointer;
	}

	.delete.sure {
		color: var(--flight);
	}

	.muted,
	.note {
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.note {
		max-width: 40rem;
		margin-top: var(--space-3);
	}
</style>
