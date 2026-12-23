<script lang="ts">
	import Ceremony from '#lib/components/Ceremony.svelte';
	import Medal from '#lib/components/Medal.svelte';
	import ThemeSwitch from '#lib/components/ThemeSwitch.svelte';
	import AtcTable from '#lib/components/scoring/AtcTable.svelte';
	import CricketTable from '#lib/components/scoring/CricketTable.svelte';
	import Counter from '#lib/components/scoring/Counter.svelte';
	import LastTurn from '#lib/components/scoring/LastTurn.svelte';
	import Pips from '#lib/components/scoring/Pips.svelte';
	import Starter from '#lib/components/scoring/Starter.svelte';
	import { keepAwake, type Awake } from '#lib/awake.ts';
	import { atcTarget, isAtc } from '#lib/engine/atc.ts';
	import { isCricket } from '#lib/engine/cricket.ts';
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { dartPoints } from '#lib/engine/x01.ts';
	import { rules } from '#lib/matchview.ts';
	import { inBoard, knowsDarts, Watcher } from '#lib/scoring/watcher.svelte.ts';
	import Board from './Board.svelte';
	import Result from './Result.svelte';
	import { layout } from './layout.ts';

	const LINGER_MS = 3200;
	const REST_AFTER_MS = 15 * 60_000;

	let { token }: { token: string } = $props();

	// The page is keyed by token, so one watcher lives as long as one link is shown.
	// svelte-ignore state_referenced_locally
	const watcher = new Watcher(token);
	let w = $state(0);
	let h = $state(0);
	let full = $state(false);
	const canFill = typeof document !== 'undefined' && document.fullscreenEnabled === true;

	let scene = $derived(watcher.scene);
	let match = $derived(scene?.match ?? null);
	let view = $derived(scene?.view ?? null);
	let moment = $derived(watcher.moment);
	let seats = $derived(match?.players.length ?? 1);
	let small = $derived(Math.min(w, h) < 500);

	// Everything is sized for a screen across the room: one unit grows with the panel it stands in.
	let bar = $derived(small ? 44 : 56);
	let band = $derived(Math.max(small ? 60 : 84, Math.min(150, Math.round(h * 0.14))));
	let cricket = $derived(match !== null && isCricket(match.config));
	let atc = $derived(match !== null && isAtc(match.config));
	// Where the player who is up has to aim, marked on the board.
	let aim = $derived.by(() => {
		if (!match || !view || !isAtc(match.config) || match.status !== 'live') return null;
		const segment = atcTarget(match.config, view.seats[view.currentSeat].liveRemaining);
		if (segment === null) return null;
		return { segment, doubles: match.config.advance === 'doubles' };
	});
	let digits = $derived(match && 'start' in match.config ? String(match.config.start).length : 3);
	let fit = $derived(layout(w, h - bar - band, seats, digits, scene !== null && knowsDarts(scene)));
	let chip = $derived(Math.min(band * 0.6, w / (small ? 9 : 12)));

	let before = $derived(
		watcher.before && match && watcher.before.match.id === match.id ? watcher.before : null
	);
	let turnTotal = $derived.by(() => {
		if (!view) return 0;
		if (cricket || atc) return view.turnMarks;
		if (view.pendingResult?.isBust) return 'Bust';
		return view.pending.reduce((sum, d) => sum + dartPoints(d), 0);
	});
	// The darts of a finished turn stay for a moment, then the board is cleared for the next player.
	let thrown = $derived(scene ? inBoard(scene) : null);
	let turnKey = $derived(thrown?.turn);
	let throwing = $derived((view?.pending.length ?? 0) > 0);
	let cleared = $state<string | undefined>();
	let hits = $derived(
		thrown && (throwing || cleared !== thrown.turn)
			? thrown.darts.map((dart, i) => ({
					key: `${thrown.turn}-${i}-${dart.segment}x${dart.multiplier}`,
					dart
				}))
			: []
	);
	$effect(() => {
		if (throwing || match?.status !== 'live') return;
		const key = turnKey;
		const timer = setTimeout(() => (cleared = key), LINGER_MS);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		watcher.start();
		return () => watcher.stop();
	});

	let awake = $state<Awake>('off');
	// A match that is over lets the screen go after a while, in case nobody closes the page.
	let status = $derived(match?.status);
	let resting = $state(false);
	$effect(() => {
		if (status === undefined || status === 'live') return;
		const timer = setTimeout(() => (resting = true), REST_AFTER_MS);
		return () => {
			clearTimeout(timer);
			resting = false;
		};
	});
	$effect(() => {
		if (resting) return;
		return keepAwake((state) => (awake = state));
	});

	async function fill() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			// The browser said no; the page works in its window too.
		}
	}
</script>

<svelte:window bind:innerWidth={w} bind:innerHeight={h} />
<svelte:document
	onvisibilitychange={() =>
		document.visibilityState === 'visible' ? watcher.start() : watcher.stop()}
	onfullscreenchange={() => (full = document.fullscreenElement !== null)}
/>

<svelte:head>
	<title>{match ? match.players.map((p) => p.displayName).join(' v ') : 'Watch'} - Dartboard</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if watcher.status === 'gone'}
	<main class="state">
		<h1>This link does not work any more</h1>
		<p>Sharing was stopped, or the match ended a while ago. Ask the players for a new link.</p>
	</main>
{:else if scene && match && view}
	<div
		class="watch"
		class:small
		class:tight={fit.tight}
		style:--unit="{fit.unit}px"
		style:--bar="{bar}px"
		style:--band="{band}px"
		style:--chip="{chip}px"
		style:--last-darts={fit.details ? undefined : 'none'}
		style:--cols={fit.cols}
		style:--rows={fit.rows}
		style:--board="{fit.board}px"
		style:--word="{(w > h - bar - band ? w - fit.board : w) * 0.28}px"
	>
		<header class="bar">
			<p class="what">{rules(match)}</p>
			<p class="live" role="status" data-lost={watcher.lost}>
				<span class="dot" aria-hidden="true"></span>
				{watcher.lost ? 'No connection' : match.status === 'live' ? 'Live' : 'Finished'}
			</p>
			{#if awake === 'tap'}<p class="tap">Click once to keep the screen on</p>{/if}
			<ThemeSwitch />
			{#if canFill}
				<button class="fill" type="button" onclick={fill}>
					{full ? 'Leave full screen' : 'Full screen'}
				</button>
			{/if}
		</header>

		<main class="stage" class:across={w > h - bar - band}>
			<div class="panels" class:table={cricket || atc}>
				{#if cricket}
					<CricketTable {match} {view} stats={scene.stats} lively={before !== null} />
				{:else if atc}
					<AtcTable {match} {view} stats={scene.stats} />
				{/if}
				{#each cricket || atc ? [] : match.players as player (player.seat)}
					{@const seat = view.seats[player.seat]}
					{@const stats = scene.stats[player.seat]}
					{@const up = match.status === 'live' && view.currentSeat === player.seat}
					<section class="panel" class:up aria-label={player.displayName} aria-current={up}>
						<header>
							<h2>
								<span class="name">{player.displayName}</span>
								{#if seats > 1 && view.legStarter === player.seat}<Starter />{/if}
							</h2>
							{#if match.config.setsToWin !== null}<span class="sets">Sets {seat.sets}</span>{/if}
							<Pips won={seat.legs} needed={match.config.legsToWin} label="Legs won" />
						</header>
						<p class="score figure" style:font-size="{fit.figure}px">
							<Counter
								value={seat.liveRemaining}
								from={before?.view.seats[player.seat]?.liveRemaining}
							/>
						</p>
						<div class="facts">
							<span>
								Match avg <b class="num">{stats.average.toFixed(1)}</b>
							</span>
							{#if stats.last}<LastTurn last={stats.last} />{/if}
						</div>
					</section>
				{/each}
				{#if moment}
					{@const who = match.players[moment.seat].displayName}
					<div class="moment {moment.kind}" role="status">
						{#if moment.kind === 'bust'}
							<p class="word score">Bust</p>
							<p class="sub">{who} stays on {moment.remaining}</p>
						{:else if moment.kind === 'max'}
							<p class="word score">{cricket ? '9 marks' : '180'}</p>
							<p class="sub">{who}</p>
						{:else}
							<p class="word score">{who}</p>
							<p class="sub">
								wins the {moment.kind}{moment.checkout === null
									? ''
									: ` with a ${moment.checkout} checkout`}
							</p>
						{/if}
					</div>
				{/if}
			</div>
			{#if fit.board > 0}
				<div class="target">
					<Board {hits} {aim} mood={moment?.kind === 'match' ? 'leg' : (moment?.kind ?? null)} />
				</div>
			{/if}
			{#if match.status === 'done' && view.winner !== null && !moment}
				<Result {match} {view} stats={scene.stats} width={w} height={h - bar - band} />
			{/if}
		</main>

		<footer class="band">
			{#if match.status === 'done'}
				{#if watcher.awards.length > 0 && !watcher.surprise}
					<ul class="awards" aria-label="New achievements">
						{#each watcher.awards as award (`${award.playerId}-${award.key}`)}
							<li>
								<Medal
									glyph={award.glyph}
									group={award.group}
									level={award.level}
									levels={award.levels}
									size="calc(var(--band) * 0.62)"
								/>
								<span><b>{award.displayName}</b>{award.name}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="hint">A rematch shows up here by itself.</p>
				{/if}
			{:else if match.status === 'aborted'}
				<p class="end score">Ended early</p>
			{:else}
				<ul class="darts" aria-label="Darts of this turn">
					{#each [0, 1, 2] as i (i)}
						<li class:empty={!view.pending[i]}>
							{view.pending[i] ? dartLabel(view.pending[i]) : ''}
						</li>
					{/each}
				</ul>
				<p class="sum score" aria-label="This turn">
					{atc ? '+' : ''}{turnTotal}
					{#if cricket}<small>{turnTotal === 1 ? 'mark' : 'marks'}</small>{/if}
				</p>
				{#if watcher.suggestion}
					{@const { kind, route } = watcher.suggestion}
					<ul class="route {kind}" aria-label={kind === 'finish' ? 'Checkout route' : 'Setup'}>
						{#each route as d, i (i)}<li>{dartLabel(d)}</li>{/each}
					</ul>
				{/if}
			{/if}
		</footer>
	</div>
	{#if watcher.ceremony}
		<Ceremony
			awards={watcher.awards}
			most={6}
			hold={5200}
			hands={false}
			onclose={() => watcher.endCeremony()}
		/>
	{/if}
{:else if watcher.lost}
	<main class="state">
		<h1>No connection</h1>
		<p>The server cannot be reached. This page keeps trying.</p>
	</main>
{/if}

<style>
	.watch {
		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: var(--bar) minmax(0, 1fr) var(--band);
		overflow: hidden;
		background: var(--slate);
		color: var(--chalk);
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		padding: 0 var(--space-4);
		border-bottom: 1px solid var(--line);
		color: var(--muted);
		white-space: nowrap;
	}

	.what {
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.live {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--sisal);
	}

	.live[data-lost='true'] {
		color: var(--chalk);
		font-weight: 600;
	}

	.live[data-lost='true'] .dot {
		border: 2px dashed var(--brass);
		background: transparent;
	}

	.fill {
		flex: none;
		min-height: 44px;
		padding: 0 var(--space-2);
		border: 0;
		background: transparent;
		font-weight: 600;
		cursor: pointer;
	}

	.small {
		--btn: 40px;
	}

	.small .fill {
		display: none;
	}

	.tap {
		flex: none;
		color: var(--chalk);
		font-weight: 600;
	}

	.stage {
		position: relative;
		display: flex;
		flex-direction: column-reverse;
		min-height: 0;
	}

	.stage.across {
		flex-direction: row;
	}

	.target {
		flex: none;
		align-self: center;
		width: var(--board);
		height: var(--board);
		padding: calc(var(--board) * 0.025);
	}

	.panels {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
		min-height: 0;
	}

	.panels.table {
		display: flex;
	}

	.awards {
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		gap: 0 calc(var(--band) * 0.3);
		flex: 1 1 0;
		min-width: 0;
		height: 100%;
		margin: 0;
		padding: 0;
		overflow: hidden;
		list-style: none;
	}

	.awards li {
		display: flex;
		align-items: center;
		gap: calc(var(--band) * 0.12);
		height: 100%;
	}

	.awards span {
		display: flex;
		flex-direction: column;
		font-size: max(13px, calc(var(--band) * 0.18));
		line-height: 1.25;
		white-space: nowrap;
	}

	.awards b {
		color: var(--brass);
	}

	.sum small {
		color: var(--muted);
		font-family: var(--font-ui);
		font-size: 0.45em;
		font-weight: 600;
	}

	.panel {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-width: 0;
		min-height: 0;
		padding: calc(var(--unit) * 0.7) var(--unit) calc(var(--unit) * 0.5);
		overflow: hidden;
		border-right: 1px solid var(--line);
		border-bottom: 1px solid var(--line);
		--small-fs: calc(var(--unit) * 0.8);
		--row-fs: calc(var(--unit) * 1.15);
		--last-dir: row;
		--last-gap: calc(var(--unit) * 0.7);
		--last-align: baseline;
	}

	/* Legs are read from across the room, too. */
	.panel header {
		--pip-w: max(8px, calc(var(--unit) * 0.5));
		--pip-h: max(26px, calc(var(--unit) * 1.9));
		--pip-gap: max(5px, calc(var(--unit) * 0.3));
	}

	/* Whose turn it is: a lit panel with the brass bar the scoring screen uses. */
	.panel.up {
		background: var(--slate-2);
	}

	.panel.up::before {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		left: 0;
		height: max(5px, calc(var(--unit) * 0.28));
		background: var(--brass);
	}

	.panel header {
		display: flex;
		align-items: center;
		gap: calc(var(--unit) * 0.6);
		min-width: 0;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: calc(var(--unit) * 0.5);
		flex: 1 1 0;
		min-width: 0;
		--starter: max(8px, calc(var(--unit) * 0.6));
		font-size: calc(var(--unit) * 1.6);
		font-weight: 800;
		line-height: 1.15;
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sets {
		flex: none;
		color: var(--muted);
		font-size: var(--small-fs);
		font-weight: 600;
	}

	.figure {
		font-weight: 800;
		line-height: 0.94;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.panel:not(.up) .figure {
		opacity: 0.72;
	}

	.facts {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		min-width: 0;
		overflow: hidden;
		color: var(--muted);
		font-size: var(--small-fs);
		line-height: 1.3;
		white-space: nowrap;
	}

	.tight .facts {
		gap: calc(var(--unit) * 0.4);
		--row-fs: var(--unit);
	}

	.facts b {
		margin-left: 0.15em;
		color: var(--chalk);
		font-size: var(--row-fs);
	}

	.band {
		display: flex;
		align-items: center;
		gap: calc(var(--chip) * 0.35);
		min-width: 0;
		padding: 0 var(--space-4);
		overflow: hidden;
		white-space: nowrap;
	}

	.darts,
	.route {
		display: flex;
		flex: none;
		gap: calc(var(--chip) * 0.1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.darts li,
	.route li {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: calc(var(--chip) * 1.3);
		height: var(--chip);
		padding: 0 calc(var(--chip) * 0.12);
		border: 2px solid var(--line);
		border-radius: calc(var(--chip) * 0.2);
		background: var(--slate-2);
		font-family: var(--font-display);
		font-size: calc(var(--chip) * 0.5);
		font-weight: 800;
	}

	.darts li.empty {
		border-style: dashed;
		background: transparent;
	}

	.sum {
		flex: none;
		min-width: 2.1ch;
		font-size: calc(var(--chip) * 0.8);
		font-weight: 800;
		line-height: 1;
	}

	.route {
		margin-left: auto;
	}

	.route li {
		border: 0;
		background: var(--flight);
		color: var(--slate);
	}

	.route.setup li {
		background: var(--setup);
		color: var(--on-setup);
	}

	.small .darts li,
	.small .route li {
		min-width: calc(var(--chip) * 1.05);
		padding: 0 2px;
	}

	.end {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: calc(var(--chip) * 0.7);
		font-weight: 800;
		line-height: 1.1;
	}

	.hint {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--muted);
		font-size: clamp(1rem, calc(var(--chip) * 0.3), 1.5rem);
	}

	.moment {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: var(--space-4);
		overflow: hidden;
		background: var(--slate);
		text-align: center;
		animation: arrive 240ms ease-out;
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: scale(0.96);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	.moment.leg,
	.moment.match {
		background: var(--brass);
		color: var(--slate);
	}

	.word {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: clamp(3rem, min(30vh, 20vw, var(--word)), 22rem);
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}

	.leg .word,
	.match .word {
		font-size: clamp(2rem, min(20vh, 12vw, calc(var(--word) * 0.75)), 14rem);
	}

	.bust .word {
		color: var(--flight);
	}

	.max .word {
		color: var(--brass);
	}

	.sub {
		font-size: clamp(1rem, min(6vh, 4vw, calc(var(--word) * 0.24)), 4rem);
		font-weight: 600;
		line-height: 1.2;
	}

	.state {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: 38rem;
		margin: 0 auto;
		padding: var(--space-7) var(--space-5);
	}

	.state h1 {
		font-size: 2rem;
	}

	.state p {
		color: var(--muted);
		font-size: 1.125rem;
	}
</style>
