<script lang="ts">
	import type { Component } from 'svelte';
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { api } from '#lib/api/default.ts';
	import type { components } from '#lib/api/schema.d.ts';
	import { href } from '#lib/base.ts';
	import HitMap from '#lib/components/HitMap.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import { plainDate } from '#lib/matchview.ts';
	import { session, type Player } from '#lib/session.svelte.ts';
	import {
		METRICS,
		PERIODS,
		chartData,
		fmtAvg,
		fmtCount,
		fmtPct,
		namesList,
		parsePeriod,
		periodFrom,
		resultWord,
		winRate,
		type Metric,
		type Period
	} from '#lib/statsview.ts';

	type PlayerStats = components['schemas']['PlayerStatsOut'];
	type TrendPoint = components['schemas']['TrendPointOut'];
	type HeadToHead = components['schemas']['HeadToHeadOut'];
	type FieldHits = components['schemas']['FieldHitsOut'];

	const params = page.url.searchParams;
	let players = $state<Player[] | null>(null);
	let playerId = $state<number | null>(Number(params.get('player')) || null);
	let leagueId = $state<number | null>(Number(params.get('league')) || null);
	let period = $state<Period>(parsePeriod(params.get('period')));
	let metric = $state<Metric>('avg');
	let opponentId = $state<number | null>(Number(params.get('vs')) || null);

	let stats = $state<PlayerStats | null>(null);
	let trend = $state<TrendPoint[] | null>(null);
	let h2h = $state<HeadToHead | null>(null);
	let hits = $state.raw<FieldHits[] | null>(null);
	let failed = $state(false);
	let Chart = $state<Component<{
		data: ReturnType<typeof chartData>;
		label: string;
		format: (value: number) => string;
	}> | null>(null);

	const names = $derived(new Map((players ?? []).map((p) => [p.id, p.displayName])));
	const leagues = $derived(session.leagues ?? []);
	const player = $derived(players?.find((p) => p.id === playerId) ?? null);
	const opponents = $derived((players ?? []).filter((p) => p.id !== playerId));
	const opponent = $derived(opponents.find((p) => p.id === opponentId) ?? null);
	const metricInfo = $derived(METRICS.find((m) => m.value === metric)!);
	const formatMetric = $derived(metric === 'checkoutPct' ? fmtPct : fmtAvg);
	const chart = $derived(trend ? chartData(trend) : null);

	onMount(async () => {
		try {
			const { data } = await api.GET('/api/v1/players');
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
		if (leagueId) parts.push(`league=${leagueId}`);
		if (period !== 'all') parts.push(`period=${period}`);
		if (opponentId) parts.push(`vs=${opponentId}`);
		replaceState(href(`/stats?${parts.join('&')}`), {});
	});

	let loadId = 0;
	$effect(() => {
		const id = playerId;
		if (id === null) return;
		const query = { leagueId: leagueId ?? undefined, from: periodFrom(period) };
		const mine = ++loadId;
		failed = false;
		Promise.all([
			api.GET('/api/v1/stats/players/{player_id}', { params: { path: { player_id: id }, query } }),
			api.GET('/api/v1/stats/players/{player_id}/trend', {
				params: { path: { player_id: id }, query: { ...query, metric, bucket: 'match' } }
			})
		])
			.then(([s, t]) => {
				if (mine !== loadId) return;
				if (!s.data || !t.data) {
					failed = Boolean(session.user);
					return;
				}
				stats = s.data;
				trend = t.data;
			})
			.catch(() => {
				if (mine === loadId) failed = true;
			});
	});

	let loadHits = 0;
	$effect(() => {
		const id = playerId;
		if (id === null) return;
		const query = { leagueId: leagueId ?? undefined, from: periodFrom(period) };
		const mine = ++loadHits;
		api
			.GET('/api/v1/stats/players/{player_id}/hits', {
				params: { path: { player_id: id }, query }
			})
			.then(({ data }) => {
				if (mine === loadHits) hits = data ?? null;
			})
			.catch(() => {
				if (mine === loadHits) hits = null;
			});
	});

	let loadH2h = 0;
	$effect(() => {
		const a = playerId;
		const b = opponentId;
		h2h = null;
		if (a === null || b === null || a === b) return;
		const mine = ++loadH2h;
		api
			.GET('/api/v1/stats/head-to-head', { params: { query: { a, b } } })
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

	const played = $derived(stats?.matchesPlayed ?? 0);
	const rate = $derived(stats ? winRate(stats.matchesWon, stats.matchesPlayed) : null);
	const detail = $derived(
		stats
			? [
					{ label: 'Matches', value: fmtCount(stats.matchesPlayed) },
					{ label: 'Legs won', value: `${stats.legsWon} of ${stats.legsPlayed}` },
					{ label: 'Highest checkout', value: fmtCount(stats.highestCheckout) },
					{
						label: 'Best leg',
						value: stats.bestLeg === null ? '\u2013' : `${stats.bestLeg} darts`
					},
					{ label: 'Highest turn', value: fmtCount(stats.highestTurn || null) },
					{ label: '180s', value: fmtCount(stats.count180) },
					{ label: '140+', value: fmtCount(stats.count140) },
					{ label: '100+', value: fmtCount(stats.count100) },
					{ label: 'Busts', value: fmtCount(stats.busts) },
					{ label: 'Darts thrown', value: fmtCount(stats.darts) }
				]
			: []
	);
</script>

<svelte:head>
	<title>Stats - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Stats</h1>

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
			<div class="period">
				<Segmented legend="Period" name="period" options={PERIODS} bind:value={period} />
			</div>
		</div>

		{#if stats && played === 0}
			<Notice title="No finished matches here">
				{player?.displayName ?? 'This player'} has no finished matches
				{leagueId || period !== 'all' ? 'for this league and period' : 'yet'}. Averages and records
				show up after the first match.
			</Notice>
		{:else if stats}
			<section class="headline" aria-label="Headline numbers">
				<div>
					<span class="lab">3-dart average</span>
					<span class="big num">{fmtAvg(stats.avg)}</span>
				</div>
				<div>
					<span class="lab">First 9</span>
					<span class="big num">{fmtAvg(stats.first9Avg)}</span>
				</div>
				<div>
					<span class="lab">Checkout</span>
					<span class="big num">{fmtPct(stats.checkoutPct)}</span>
					{#if stats.checkoutPct === null}<span class="sub">needs dart-by-dart entry</span>{/if}
				</div>
				<div>
					<span class="lab">Win rate</span>
					<span class="big num">{fmtPct(rate)}</span>
					<span class="sub">{stats.matchesWon} of {stats.matchesPlayed} matches</span>
				</div>
			</section>

			<dl class="grid">
				{#each detail as item (item.label)}
					<div>
						<dt>{item.label}</dt>
						<dd class="num">{item.value}</dd>
					</div>
				{/each}
			</dl>
			{#if stats.scoreOnlyLegs > 0}
				<p class="note">
					{stats.scoreOnlyLegs}
					{stats.scoreOnlyLegs === 1 ? 'leg was' : 'legs were'} played before dart-by-dart entry (score
					only). They count for averages, but not for checkout % or best leg.
				</p>
			{/if}

			<section aria-labelledby="trend">
				<div class="head">
					<h2 id="trend">Trend</h2>
					<div class="metric">
						<Segmented legend="Show" name="metric" options={METRICS} bind:value={metric} />
					</div>
				</div>
				{#if chart && chart.xs.length >= 2}
					{#if Chart}
						<Chart data={chart} label="{metricInfo.label} per match" format={formatMetric} />
						<p class="note">One dot per match, the line is the average of the last 5.</p>
					{:else}
						<p class="muted" aria-live="polite">Loading chart...</p>
					{/if}
				{:else}
					<p class="muted">Two finished matches are enough to draw a trend.</p>
				{/if}
			</section>

			{#if hits}
				<section aria-labelledby="hits">
					<h2 id="hits">Where the darts land</h2>
					{#if hits.some((h) => h.segment > 0)}
						<HitMap {hits} name={player?.displayName ?? ''} />
					{:else}
						<p class="muted">This needs darts entered one by one, with Numbers or All fields.</p>
					{/if}
				</section>
			{/if}

			<section aria-labelledby="recent">
				<h2 id="recent">Recent matches</h2>
				<ul class="rows">
					{#each stats.recent as m (m.matchId)}
						<li>
							<a class="match" href={href(`/match/${m.matchId}`)}>
								<span class="who">
									<span class="res" class:won={m.won}>{resultWord(m.won)}</span>
									<span class="vs">
										{namesList(m.opponentIds, names) || 'Solo'}
									</span>
								</span>
								<span class="meta">
									<span class="num av">{fmtAvg(m.avg)}</span>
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
						</select>
					</label>
				</div>
				{#if h2h && opponent && player}
					{#if h2h.matches === 0}
						<p class="muted">
							No finished matches between {player.displayName} and {opponent.displayName} yet.
						</p>
					{:else}
						<div class="versus">
							{#each [{ name: player.displayName, side: h2h.a }, { name: opponent.displayName, side: h2h.b }] as s (s.side.playerId)}
								<div class:lead={s.side.matchesWon > (s.side === h2h.a ? h2h.b : h2h.a).matchesWon}>
									<span class="lab">{s.name}</span>
									<span class="big num">{s.side.matchesWon}</span>
									<span class="sub">
										{s.side.legsWon} legs, average <span class="num">{fmtAvg(s.side.avg)}</span>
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
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-4);
		margin-bottom: var(--space-6);
	}

	.pick {
		display: block;
		flex: 1 1 14rem;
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
		min-height: 64px;
		padding: 0 var(--space-4);
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: var(--slate-2);
		color: var(--chalk);
		font: inherit;
		font-size: 1.25rem;
	}

	select:focus {
		border-color: var(--brass);
	}

	.period {
		flex: 2 1 22rem;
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
