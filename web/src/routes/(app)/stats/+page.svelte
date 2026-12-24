<script lang="ts">
	import { DEMO } from '#lib/demo/flag.ts';
	import type { Component } from 'svelte';
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api/default.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { href } from '#lib/base.ts';
	import HitCompare from '#lib/components/HitCompare.svelte';
	import HitMap from '#lib/components/HitMap.svelte';
	import NumberRates from '#lib/components/NumberRates.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { plainDate } from '#lib/matchview.ts';
	import { session, type Player } from '#lib/session.svelte.ts';
	import {
		GAMES,
		GAME_NAMES,
		METRICS,
		PERIODS,
		atcSheet,
		chartData,
		cricketSheet,
		fmtAvg,
		fmtMpr,
		fmtPct,
		namesList,
		parseGame,
		parsePeriod,
		periodFrom,
		resultWord,
		x01Sheet,
		type Game,
		type Metric,
		type Period,
		type Sheet
	} from '#lib/statsview.ts';

	type TrendPoint = components['schemas']['TrendPointOut'];
	type HeadToHead = components['schemas']['HeadToHeadOut'];
	type FieldHits = components['schemas']['FieldHitsOut'];

	const params = page.url.searchParams;
	let players = $state<Player[] | null>(null);
	let computers = $state<Player[]>([]);
	let playerId = $state<number | null>(Number(params.get('player')) || null);
	let leagueId = $state<number | null>(Number(params.get('league')) || null);
	let period = $state<Period>(parsePeriod(params.get('period')));
	let game = $state<Game>(parseGame(params.get('game')));
	let metric = $derived<Metric>(METRICS[game][0].value);
	let opponentId = $state<number | null>(Number(params.get('vs')) || null);

	let sheet = $state.raw<Sheet | null>(null);
	let trend = $state.raw<{ metric: Metric; points: TrendPoint[] } | null>(null);
	let h2h = $state<HeadToHead | null>(null);
	let hits = $state.raw<FieldHits[] | null>(null);
	/** The darts of the player to compare with, and whose they are. */
	let otherHits = $state.raw<{ id: number; hits: FieldHits[] } | null>(null);
	let failed = $state(false);
	let Chart = $state<Component<{
		data: ReturnType<typeof chartData>;
		label: string;
		format: (value: number) => string;
	}> | null>(null);

	const names = $derived(
		new Map([...(players ?? []), ...computers].map((p) => [p.id, p.displayName]))
	);
	const leagues = $derived(session.leagues ?? []);
	const player = $derived(players?.find((p) => p.id === playerId) ?? null);
	const opponents = $derived((players ?? []).filter((p) => p.id !== playerId));
	const opponent = $derived([...opponents, ...computers].find((p) => p.id === opponentId) ?? null);
	const FORMATS: Record<Metric, (value: number) => string> = {
		avg: fmtAvg,
		first9: fmtAvg,
		checkoutPct: fmtPct,
		mpr: fmtMpr,
		hitRate: fmtPct
	};
	const metricLabel = $derived(
		METRICS[game].find((m) => m.value === trend?.metric)?.label ?? 'Average'
	);
	const chart = $derived(trend ? chartData(trend.points) : null);

	onMount(async () => {
		try {
			const [{ data }, bots] = await Promise.all([
				api.GET('/api/v1/players'),
				api.GET('/api/v1/computers')
			]);
			computers = bots.data ?? [];
			if (!data) {
				failed = Boolean(session.user);
				return;
			}
			players = data;
			const mine = session.user?.player?.id;
			if (!data.some((p) => p.id === playerId)) {
				playerId = data.some((p) => p.id === mine) ? (mine as number) : (data[0]?.id ?? null);
			}
		} catch {
			failed = true;
		}
	});

	// Keep the choice in the address, so a reload or a shared link shows the same page.
	$effect(() => {
		if (playerId === null) return;
		const parts = [`player=${playerId}`];
		if (game !== 'x01') parts.push(`game=${game}`);
		if (leagueId) parts.push(`league=${leagueId}`);
		if (period !== 'all') parts.push(`period=${period}`);
		if (opponentId) parts.push(`vs=${opponentId}`);
		replaceState(href(`/stats?${parts.join('&')}`), {});
	});

	async function loadSheet(
		of: Game,
		id: number,
		query: { leagueId?: number; from?: string }
	): Promise<Sheet | null> {
		const params = { path: { player_id: id }, query };
		if (of === 'cricket') {
			const { data } = await api.GET('/api/v1/stats/players/{player_id}/cricket', { params });
			return data ? cricketSheet(data) : null;
		}
		if (of === 'atc') {
			const { data } = await api.GET('/api/v1/stats/players/{player_id}/atc', { params });
			return data ? atcSheet(data) : null;
		}
		const { data } = await api.GET('/api/v1/stats/players/{player_id}', { params });
		return data ? x01Sheet(data) : null;
	}

	let loadId = 0;
	$effect(() => {
		const id = playerId;
		if (id === null) return;
		const query = { leagueId: leagueId ?? undefined, from: periodFrom(period) };
		const shown = metric;
		const mine = ++loadId;
		failed = false;
		Promise.all([
			loadSheet(game, id, query),
			api.GET('/api/v1/stats/players/{player_id}/trend', {
				params: { path: { player_id: id }, query: { ...query, metric: shown, bucket: 'match' } }
			})
		])
			.then(([s, t]) => {
				if (mine !== loadId) return;
				if (!s || !t.data) {
					failed = Boolean(session.user);
					return;
				}
				sheet = s;
				trend = { metric: shown, points: t.data };
			})
			.catch(() => {
				if (mine === loadId) failed = true;
			});
	});

	/** Around the Clock has a hit rate per number instead, so there is nothing to load for it. */
	async function loadHits(id: number | null): Promise<FieldHits[] | null> {
		if (id === null || game === 'atc') return null;
		const query = { leagueId: leagueId ?? undefined, from: periodFrom(period), mode: game };
		try {
			const { data } = await api.GET('/api/v1/stats/players/{player_id}/hits', {
				params: { path: { player_id: id }, query }
			});
			return data ?? null;
		} catch {
			return null;
		}
	}

	let hitsId = 0;
	$effect(() => {
		const mine = ++hitsId;
		void loadHits(playerId).then((data) => {
			if (mine === hitsId) hits = data;
		});
	});

	let otherId = 0;
	$effect(() => {
		const id = opponent?.id ?? null;
		const mine = ++otherId;
		void loadHits(id).then((data) => {
			if (mine === otherId) otherHits = id !== null && data ? { id, hits: data } : null;
		});
	});

	const onBoard = (list: FieldHits[]) => list.some((h) => h.segment > 0);

	let loadH2h = 0;
	$effect(() => {
		const a = playerId;
		const b = opponentId;
		const mode = game;
		h2h = null;
		if (a === null || b === null || a === b) return;
		const mine = ++loadH2h;
		api
			.GET('/api/v1/stats/head-to-head', { params: { query: { a, b, mode } } })
			.then(({ data }) => {
				if (mine === loadH2h && data) h2h = data;
			})
			.catch(() => {});
	});

	// The chart library is only fetched once there is something to draw.
	$effect(() => {
		if (!Chart && chart && chart.xs.length >= 2) {
			void import('#lib/components/TrendChart.svelte').then((m) => (Chart = m.default));
		}
	});
</script>

<svelte:head>
	<title>Stats - Dartboard</title>
</svelte:head>

<div class="page">
	<div class="title">
		<h1>Stats</h1>
		{#if playerId !== null}
			<a class="btn" href={href(`/achievements?player=${playerId}`)}>Achievements</a>
		{/if}
	</div>

	{#if failed}
		<Notice title="Could not load the numbers">
			The statistics did not come through.
			{#snippet action()}
				<a class="btn" href={href('/stats')} data-sveltekit-reload>Try again</a>
			{/snippet}
		</Notice>
	{:else if players && players.length === 0}
		<Notice title="No players yet">Statistics appear here once players have thrown darts.</Notice>
	{:else if players}
		<div class="controls">
			<label class="pick">
				<span>Player</span>
				<select bind:value={playerId}>
					{#each players as p (p.id)}
						<option value={p.id}>{p.displayName}</option>
					{/each}
				</select>
			</label>
			{#if leagues.length > 0}
				<label class="pick">
					<span>League</span>
					<select bind:value={leagueId}>
						<option value={null}>All matches</option>
						{#each leagues as l (l.id)}
							<option value={l.id}>{l.name}</option>
						{/each}
					</select>
				</label>
			{/if}
			<div class="game">
				<Segmented legend="Game" name="game" options={GAMES} bind:value={game} />
			</div>
			{#if !DEMO}
				<div class="period">
					<Segmented legend="Period" name="period" options={PERIODS} bind:value={period} />
				</div>
			{/if}
		</div>
		{#if DEMO}
			<p class="note">Sample matches. What you play in the demo is not added to these numbers.</p>
		{/if}

		{#if sheet && sheet.played === 0}
			<Notice title="No finished matches here">
				{player?.displayName ?? 'This player'} has no finished {GAME_NAMES[sheet.game]} matches
				{leagueId || period !== 'all' ? 'for this league and period' : 'yet'}. Averages and records
				show up after the first match.
			</Notice>
		{:else if sheet}
			<section class="headline" aria-label="Headline numbers">
				{#each sheet.headline as item (item.label)}
					<div>
						<span class="lab">{item.label}</span>
						<span class="big num">{item.value}</span>
						{#if item.hint}<span class="sub">{item.hint}</span>{/if}
					</div>
				{/each}
			</section>

			<dl class="grid">
				{#each sheet.detail as item (item.label)}
					<div>
						<dt>{item.label}</dt>
						<dd class="num">{item.value}</dd>
					</div>
				{/each}
			</dl>
			{#if sheet.scoreOnlyLegs > 0}
				<p class="note">
					{sheet.scoreOnlyLegs}
					{sheet.scoreOnlyLegs === 1 ? 'leg was' : 'legs were'} played before dart-by-dart entry (score
					only). They count for averages, but not for checkout % or best leg.
				</p>
			{/if}

			<section aria-labelledby="trend">
				<div class="head">
					<h2 id="trend">{METRICS[game].length > 1 ? 'Trend' : METRICS[game][0].label}</h2>
					{#if METRICS[game].length > 1}
						<div class="metric">
							<Segmented legend="Show" name="metric" options={METRICS[game]} bind:value={metric} />
						</div>
					{/if}
				</div>
				{#if chart && chart.xs.length >= 2}
					{#if Chart}
						<Chart data={chart} label="{metricLabel} per match" format={FORMATS[trend!.metric]} />
						<p class="note">One dot per match, the line is the average of the last 5.</p>
					{:else}
						<p class="muted" aria-live="polite">Loading chart...</p>
					{/if}
				{:else}
					<p class="muted">Two finished matches are enough to draw a trend.</p>
				{/if}
			</section>

			{#if sheet.game === 'atc'}
				<section aria-labelledby="numbers">
					<h2 id="numbers">Hit rate per number</h2>
					<NumberRates numbers={sheet.numbers} />
				</section>
			{:else if hits}
				<section aria-labelledby="hits">
					<div class="head">
						<h2 id="hits">Where the darts land</h2>
						{#if opponents.length > 0 && onBoard(hits)}
							<label class="pick">
								<span>Compare with</span>
								<select bind:value={opponentId}>
									<option value={null}>Nobody</option>
									{#each opponents as p (p.id)}
										<option value={p.id}>{p.displayName}</option>
									{/each}
									{#if computers.length > 0}
										<optgroup label="Computer">
											{#each computers as p (p.id)}<option value={p.id}>
													{p.displayName}
												</option>{/each}
										</optgroup>
									{/if}
								</select>
							</label>
						{/if}
					</div>
					{#if onBoard(hits)}
						{#if opponent && otherHits?.id === opponent.id && onBoard(otherHits.hits)}
							<HitCompare
								a={{ name: player?.displayName ?? '', hits }}
								b={{ name: opponent.displayName, hits: otherHits.hits }}
							/>
						{:else}
							{#if opponent && otherHits?.id === opponent.id}
								<p class="muted">
									{opponent.displayName} has no darts to compare here. They need to be entered one by
									one.
								</p>
							{/if}
							<HitMap {hits} name={player?.displayName ?? ''} />
						{/if}
					{:else}
						<p class="muted">This needs darts entered one by one, with Numbers or All fields.</p>
					{/if}
				</section>
			{/if}

			<section aria-labelledby="recent">
				<h2 id="recent">Recent matches</h2>
				<ul class="rows">
					{#each sheet.recent as m (m.matchId)}
						<li>
							<a class="match" href={href(`/match/${m.matchId}`)}>
								<span class="who">
									<span class="res" class:won={m.won}>{resultWord(m.won)}</span>
									<span class="vs">
										{namesList(m.opponentIds, names) || 'Solo'}
									</span>
								</span>
								<span class="meta">
									<span class="num av">{sheet.average(m.avg)}</span>
									<span class="when">
										{plainDate(m.playedAt)}{m.scoreOnly ? ', score only' : ''}
									</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<section aria-labelledby="h2h">
				<div class="head">
					<h2 id="h2h">Head to head</h2>
					<label class="pick">
						<span>Against</span>
						<select bind:value={opponentId}>
							<option value={null}>Choose a player</option>
							{#each opponents as p (p.id)}
								<option value={p.id}>{p.displayName}</option>
							{/each}
							{#if computers.length > 0}
								<optgroup label="Computer">
									{#each computers as p (p.id)}<option value={p.id}>{p.displayName}</option>{/each}
								</optgroup>
							{/if}
						</select>
					</label>
				</div>
				{#if h2h && opponent && player}
					{#if h2h.matches === 0}
						<p class="muted">
							No finished {GAME_NAMES[sheet.game]} matches between {player.displayName}
							and {opponent.displayName} yet.
						</p>
					{:else}
						<div class="versus">
							{#each [{ name: player.displayName, side: h2h.a }, { name: opponent.displayName, side: h2h.b }] as s (s.side.playerId)}
								<div class:lead={s.side.matchesWon > (s.side === h2h.a ? h2h.b : h2h.a).matchesWon}>
									<span class="lab">{s.name}</span>
									<span class="big num">{s.side.matchesWon}</span>
									<span class="sub">
										{s.side.legsWon} legs, {sheet.averageName}
										<span class="num">{sheet.average(s.side.avg)}</span>
									</span>
								</div>
							{/each}
						</div>
						<p class="note">
							{h2h.matches} finished {h2h.matches === 1 ? 'match' : 'matches'} played against each other.
						</p>
					{/if}
				{:else if !opponent}
					<p class="muted">Pick an opponent to see who is ahead.</p>
				{/if}
			</section>
		{:else}
			<p class="muted" aria-live="polite">Loading...</p>
		{/if}
	{:else}
		<p class="muted" aria-live="polite">Loading...</p>
	{/if}
</div>

<style>
	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-4);
		margin-bottom: var(--space-5);
	}

	h1 {
		font-size: clamp(2.25rem, 5vw, 3.25rem);
		letter-spacing: -0.02em;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-4);
		margin-bottom: var(--space-6);
	}

	.pick {
		display: block;
		flex: 1 1 11rem;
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
		flex: 1 1 16rem;
		min-width: 0;
	}

	.period {
		flex: 1 1 20rem;
		min-width: 0;
	}

	.headline {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--space-5) var(--space-5);
		padding-bottom: var(--space-5);
		border-bottom: 1px solid var(--line);
	}

	.lab {
		display: block;
		color: var(--muted);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.big {
		display: block;
		font-size: clamp(2.5rem, 7vw, 4.5rem);
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: -0.02em;
	}

	.sub {
		display: block;
		color: var(--muted);
		font-size: 1rem;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
		gap: 0 var(--space-5);
		margin: 0 0 var(--space-5);
	}

	.grid > div {
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--line);
	}

	.grid dt {
		color: var(--muted);
		font-size: 1rem;
	}

	.grid dd {
		margin: 0;
		font-size: 1.625rem;
		font-weight: 600;
	}

	section {
		margin-top: var(--space-6);
	}

	h2 {
		font-size: 1.5rem;
		margin-bottom: var(--space-4);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
		margin-bottom: var(--space-4);
	}

	.head h2 {
		margin: 0;
	}

	.metric {
		flex: 1 1 20rem;
		max-width: 28rem;
	}

	.head .pick {
		flex: 0 1 18rem;
	}

	.muted,
	.note {
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.note {
		margin-top: var(--space-3);
		max-width: 40rem;
	}

	.rows > li {
		padding: 0;
	}

	.match {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-5);
		width: 100%;
		min-height: 72px;
		padding: var(--space-3) var(--space-2);
		color: inherit;
		text-decoration: none;
	}

	.match:active {
		background: var(--slate-2);
	}

	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-3);
		min-width: 0;
	}

	.res {
		color: var(--muted);
		font-weight: 600;
	}

	.res.won {
		color: var(--sisal);
		font-weight: 700;
	}

	.vs {
		min-width: 0;
		overflow-wrap: anywhere;
		font-weight: 500;
	}

	.meta {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: flex-end;
	}

	.av {
		font-size: 1.5rem;
		font-weight: 600;
		line-height: 1.1;
	}

	.when {
		color: var(--muted);
		font-size: 1rem;
	}

	.versus {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-5);
	}

	.versus > div {
		min-width: 0;
		padding-left: var(--space-4);
		border-left: 4px solid var(--line);
	}

	.versus > .lead {
		border-left-color: var(--sisal);
	}

	.versus .lab {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 720px) {
		.headline {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
