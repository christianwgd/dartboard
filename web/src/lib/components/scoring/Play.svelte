<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { href } from '#lib/base.ts';
	import ThemeSwitch from '#lib/components/ThemeSwitch.svelte';
	import { rules } from '#lib/matchview.ts';
	import { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import type { DemoRule } from '#lib/scoring/demo.ts';
	import AtcPad from './AtcPad.svelte';
	import AtcTable from './AtcTable.svelte';
	import BoardPad from './BoardPad.svelte';
	import ComputerPad from './ComputerPad.svelte';
	import CricketPad from './CricketPad.svelte';
	import CricketTable from './CricketTable.svelte';
	import DeleteMatch from './DeleteMatch.svelte';
	import MatchSummary from './MatchSummary.svelte';
	import NextPad from './NextPad.svelte';
	import SharePanel from './SharePanel.svelte';
	import Scoreboard from './Scoreboard.svelte';
	import TapPad from './TapPad.svelte';
	import TotalPad from './TotalPad.svelte';
	import TurnStrip from './TurnStrip.svelte';

	let {
		id,
		demo = 0,
		rule = null,
		offline = false
	}: { id: number; demo?: number; rule?: DemoRule | null; offline?: boolean } = $props();

	// The screen is keyed by match id, so one scorer lives exactly as long as one match is shown.
	// svelte-ignore state_referenced_locally
	const scorer = new Scorer(id, demo, rule);
	let menu = $state(false);
	let ending = $state(false);
	let menuBox = $state<HTMLElement>();
	// iOS Safari reports 100vh for the tallest the page can be, so sizes come from the real height.
	let innerHeight = $state(0);
	let innerWidth = $state(0);
	// The one-tap pad has 63 keys. Where they would get too small it is not offered, and a device
	// that remembers it (a tablet in split view, say) shows the board keypad until there is room.
	let roomy = $derived(
		innerWidth * 4 >= innerHeight * 5
			? innerWidth >= 960 && innerHeight >= 500
			: innerWidth >= 600 && innerHeight >= 760
	);
	let mode = $derived(scorer.mode === 'tap' && !roomy ? 'board' : scorer.mode);
	let modes = $derived([
		['board', 'Numbers'] as const,
		...(roomy ? [['tap', 'All fields'] as const] : []),
		['total', 'Total'] as const
	]);

	$effect(() => {
		// Once per screen: nothing that load() reads may run this again, or it would close the scorer.
		untrack(() => void scorer.load(offline));
		return () => scorer.dispose();
	});

	let match = $derived(scorer.match);
	let x01 = $derived(!scorer.cricket && !scorer.atc);
	let flash = $derived(scorer.flash);
	// The keypad stays in place under the Next key, so nothing has to be built again for each turn.
	let waiting = $derived(scorer.complete && scorer.selected === null);
	let computer = $derived(scorer.computer !== null);

	// A computer throws at the pace of a person, and waits while the menu is open.
	$effect(() => {
		if (scorer.status !== 'ready' || !computer || menu) return;
		// Every dart and every turn starts a new wait.
		void scorer.turns;
		const thrown = scorer.pending.length;
		const pause = untrack(() => {
			if (scorer.flash?.kind === 'leg') return 2800;
			if (scorer.flash?.kind === 'bust') return 1700;
			if (scorer.complete) return scorer.view?.pendingResult?.isCheckout ? 2000 : 1400;
			return thrown === 0 ? 1000 : 850;
		});
		const timer = setTimeout(() => scorer.playComputer(), pause);
		return () => clearTimeout(timer);
	});
	let aborted = $derived(scorer.match?.status === 'aborted');

	let description = $derived(match ? rules(match) : '');

	let syncText = $derived(
		scorer.sync === 'offline'
			? scorer.queued > 0
				? `Offline, ${scorer.queued} waiting`
				: 'Offline'
			: scorer.sync === 'saving'
				? 'Saving'
				: 'Saved'
	);

	async function rematch(first: number) {
		const next = await scorer.rematch(first);
		if (!next) return false;
		if (demo > 0) scorer.resetDemo();
		else await goto(href(`/match/${next.id}`));
		return true;
	}

	async function endMatch() {
		if (await scorer.abort()) await goto(href('/'));
		closeMenu();
	}

	function closeMenu() {
		menu = false;
		ending = false;
	}
</script>

<svelte:window
	ononline={() => scorer.flush()}
	bind:innerHeight
	bind:innerWidth
	onpointerdown={(event) => {
		if (menu && !menuBox?.contains(event.target as Node)) closeMenu();
	}}
	onkeydown={(event) => {
		if (menu && event.key === 'Escape') closeMenu();
	}}
/>
<svelte:document
	onvisibilitychange={() => document.visibilityState === 'visible' && scorer.flush()}
/>

<svelte:head>
	<title>{match ? match.players.map((p) => p.displayName).join(' v ') : 'Match'} - Dartboard</title>
</svelte:head>

<div
	class="oche"
	class:cricket={scorer.cricket && !scorer.finished}
	class:atc={scorer.atc && !scorer.finished}
	class:tap={x01 && mode === 'tap' && !aborted && !scorer.finished}
	style:--vh={innerHeight > 0 ? `${innerHeight / 100}px` : undefined}
>
	<header class="bar">
		<a class="home" href={href('/')} aria-label="Home">
			<svg
				viewBox="0 0 24 24"
				width="26"
				height="26"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
				focusable="false"
			>
				<path d="m15 5-7 7 7 7" />
			</svg>
			<span class="long">Home</span>
		</a>
		<p class="what">{description}</p>
		<p class="sync" data-state={scorer.sync} role="status">
			<span class="dot" aria-hidden="true"></span>
			<span class="label">{syncText}</span>
			{#if scorer.sync === 'offline' && scorer.queued > 0}<span
					class="badge num"
					aria-hidden="true"
				>
					{scorer.queued}
				</span>{/if}
		</p>
		{#if scorer.status === 'ready' && !scorer.finished && !aborted && x01}
			<div class="mode" role="group" aria-label="Input">
				{#each modes as [key, label] (key)}
					<button
						type="button"
						disabled={scorer.complete}
						aria-pressed={mode === key}
						onclick={() => scorer.setMode(key)}
					>
						{label}
					</button>
				{/each}
			</div>
		{/if}
		<ThemeSwitch />
		{#if scorer.status === 'ready' && !aborted && (!scorer.locked || scorer.link !== undefined)}
			<div class="more" bind:this={menuBox}>
				<button
					class="btn leave"
					type="button"
					aria-label="Match menu"
					aria-expanded={menu}
					onclick={() => (menu ? closeMenu() : (menu = true))}
				>
					<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
						<circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle
							cx="19"
							cy="12"
							r="2.2"
						/>
					</svg>
				</button>
				{#if menu}
					<div class="menu" role="group" aria-label="Match menu">
						{#if scorer.link !== undefined}<SharePanel {scorer} />{/if}
						{#if !scorer.locked}
							<div class="finish" class:split={scorer.link !== undefined}>
								{#if ending}
									<p>End this match for good? It will not count in the statistics.</p>
									<button class="btn" type="button" onclick={closeMenu}>Keep playing</button>
									<button class="btn" type="button" onclick={endMatch}>End for good</button>
								{:else}
									<button class="btn" type="button" onclick={() => (ending = true)}>
										End match
									</button>
									<DeleteMatch {scorer} />
								{/if}
							</div>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</header>

	{#if scorer.status === 'ready' && scorer.view && scorer.base}
		{#if scorer.finished}
			<main class="done">
				<MatchSummary {scorer} onrematch={rematch} ondone={() => goto(href('/'))} />
			</main>
		{:else}
			<main class="left">
				{#if scorer.cricket && match}
					<CricketTable {match} view={scorer.view} stats={scorer.stats} lively={scorer.touched} />
					<TurnStrip {scorer} />
				{:else if scorer.atc && match}
					<AtcTable {match} view={scorer.view} stats={scorer.stats} />
					<TurnStrip {scorer} />
				{:else}
					<Scoreboard {scorer}>
						<TurnStrip {scorer} />
					</Scoreboard>
				{/if}
				{#if flash}
					<div class="flash {flash.kind}" role="status" aria-live="assertive">
						{#if flash.kind === 'bust'}
							<p class="word score">Bust</p>
							<p class="sub">
								{match?.players[flash.seat].displayName} stays on {flash.remaining}.
								{#if !scorer.complete}
									{match?.players[scorer.view.currentSeat].displayName} is up.
								{/if}
							</p>
						{:else if flash.kind === 'leg'}
							<p class="word name score">{match?.players[flash.seat].displayName}</p>
							<p class="sub">
								wins the leg
								<span class="tally score">
									{scorer.view.seats[flash.seat].legs}
									{#if scorer.view.seats[flash.seat].legs > 0}of {match?.config.legsToWin}{/if}
								</span>
							</p>
							{#if flash.checkout !== null}
								<p class="sub co">
									Checkout
									<span class="score">{flash.checkout}</span>
								</p>
							{/if}
						{:else}
							<p class="word score">{scorer.cricket ? '9 marks' : '180'}</p>
							<p class="sub">{match?.players[flash.seat].displayName}</p>
						{/if}
					</div>
				{/if}
			</main>
			<section class="right" aria-label={aborted ? 'Match ended' : 'Input'}>
				{#if aborted}
					<div class="ended">
						<p role="status">This match was ended early. It does not count in the statistics.</p>
						<a class="btn" href={href('/')}>Home</a>
						<DeleteMatch {scorer} />
					</div>
				{:else}
					<div class="keypad" class:covered={waiting || computer}>
						{#if scorer.cricket}
							<CricketPad {scorer} />
						{:else if scorer.atc}
							<AtcPad {scorer} />
						{:else if mode === 'board'}
							<BoardPad {scorer} />
						{:else if mode === 'tap'}
							<TapPad {scorer} />
						{:else}
							<TotalPad {scorer} />
						{/if}
					</div>
					{#if computer}
						<div class="onward"><ComputerPad {scorer} /></div>
					{:else if waiting}
						<div class="onward"><NextPad {scorer} /></div>
					{/if}
				{/if}
			</section>
		{/if}
		{#if scorer.notice}
			<div class="toast" role="status">
				<p>{scorer.notice}</p>
				<button class="btn" type="button" onclick={() => (scorer.notice = '')}>OK</button>
			</div>
		{/if}
	{:else if scorer.status === 'failed'}
		<main class="state">
			<h1>{scorer.failure}</h1>
			<div class="row">
				<button class="btn" type="button" onclick={() => scorer.load()}>Try again</button>
				<a class="btn" href={href('/')}>Home</a>
			</div>
		</main>
	{/if}
</div>

<style>
	/* Sizes follow the window: widths in px or vw, heights in --vh (1% of the real height). The
	   board takes the space the keypad leaves. Roomy tablet values first, then compact (phones and
	   short windows), then the side-by-side layout for landscape. */
	.oche {
		--vh: 1vh;
		--bw: 100vw;
		--k: 56px;
		--gap: 8px;
		--bar-h: 56px;
		--btn: 52px;
		--icon: 26px;
		--pad-l: var(--space-4);
		--pad-r: var(--space-3);
		--bar-w: 8px;
		--name-fs: clamp(1.375rem, min(calc(var(--vh) * 5), calc(var(--bw) / 12)), 2.75rem);
		--small-fs: clamp(0.8125rem, calc(var(--vh) * 1.8), 1.125rem);
		--facts-fs: clamp(1.125rem, calc(var(--vh) * 3), 2rem);
		--row-h: clamp(44px, calc(var(--vh) * 7.5), 80px);
		--row-h-crowd: clamp(34px, calc(var(--vh) * 5), 52px);
		--row-fs: clamp(1.0625rem, calc(var(--vh) * 2.4), 1.5rem);
		--left-fs: clamp(1.5rem, calc(var(--vh) * 5), 3.5rem);
		--left-fs-crowd: clamp(1.25rem, calc(var(--vh) * 3.6), 2.25rem);
		--chip-h: clamp(44px, calc(var(--vh) * 6.5), 60px);
		--chip-w: clamp(64px, calc(var(--bw) / 9), 96px);
		--chip-fs: clamp(1.25rem, calc(var(--vh) * 2.6), 1.75rem);
		--key-fs: clamp(1.5rem, calc(var(--vh) * 3.4), 2.25rem);
		--act-fs: clamp(0.9375rem, calc(var(--vh) * 1.8), 1.1875rem);
		--value-fs: clamp(2.5rem, calc(var(--vh) * 7), 5rem);
		--pad-min: 360px;
		--pad-h: clamp(var(--pad-min), calc(var(--vh) * 42), 560px);
		--pad-w: clamp(344px, 42vw, 560px);

		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: calc(var(--bar-h) + env(safe-area-inset-top, 0px)) minmax(0, 1fr) var(
				--pad-h
			);
		padding-bottom: env(safe-area-inset-bottom);
		overflow: hidden;
		background: var(--slate);
		color: var(--chalk);
	}

	/* Phones and short windows: smaller controls, but keys stay at 44px or more. */
	@media (max-width: 480px), (max-height: 500px) {
		.oche {
			--k: 44px;
			--gap: 6px;
			--bar-h: 48px;
			--btn: 44px;
			--icon: 20px;
			--pad-l: 10px;
			--pad-r: 8px;
			--bar-w: 6px;
			--name-fs: clamp(1.125rem, min(calc(var(--vh) * 3.6), calc(var(--bw) / 11)), 1.75rem);
			--small-fs: clamp(0.75rem, calc(var(--vh) * 1.9), 0.9375rem);
			--facts-fs: clamp(1rem, calc(var(--vh) * 3), 1.375rem);
			--row-h: clamp(30px, calc(var(--vh) * 6.5), 52px);
			--row-h-crowd: clamp(26px, calc(var(--vh) * 4.4), 36px);
			--row-fs: clamp(0.9375rem, calc(var(--vh) * 2.4), 1.25rem);
			--left-fs: clamp(1.25rem, calc(var(--vh) * 4.4), 2rem);
			--left-fs-crowd: clamp(1.0625rem, calc(var(--vh) * 3.4), 1.5rem);
			--chip-h: clamp(36px, calc(var(--vh) * 6), 48px);
			--chip-w: clamp(52px, calc(var(--bw) / 7), 80px);
			--chip-fs: clamp(1rem, calc(var(--vh) * 2.6), 1.375rem);
			--key-fs: clamp(1.25rem, calc(var(--vh) * 3.4), 1.75rem);
			--act-fs: clamp(0.75rem, calc(var(--vh) * 1.8), 1rem);
			--value-fs: clamp(1.75rem, calc(var(--vh) * 6), 3rem);
			--pad-min: 268px;
			--pad-h: clamp(var(--pad-min), calc(var(--vh) * 40), 560px);
			--pad-w: clamp(280px, 42vw, 560px);
		}
	}

	/* Very small screens: the facts line gives way to the score. */
	@media (max-width: 480px) and (max-height: 640px), (max-height: 420px) {
		.oche {
			--facts: none;
			--strip-turn: block;
		}
	}

	/* Low windows that still stack, nearly square ones: the keypad gives room to the score. */
	@media (min-width: 481px) and (min-height: 501px) and (max-height: 760px) {
		.oche {
			--k: 46px;
			--pad-min: 280px;
			--pad-h: var(--pad-min);
		}
	}

	.oche.tap {
		--pad-h: clamp(330px, calc(var(--vh) * 46), 620px);
	}

	/* Cricket and Around the Clock need few keys and room for the table. */
	.oche.cricket,
	.oche.atc {
		--pad-h: clamp(216px, calc(var(--vh) * 34), 440px);
		--pad-now: 100vw;
		--strip-turn: block;
	}

	/* Landscape: the keypad stands on the right. */
	@media (min-aspect-ratio: 5/4) {
		.oche {
			--bw: calc(100vw - var(--pad-w));
			grid-template-columns: minmax(0, 1fr) var(--pad-w);
			grid-template-rows: calc(var(--bar-h) + env(safe-area-inset-top, 0px)) minmax(0, 1fr);
		}

		.oche.tap {
			--pad-w: clamp(540px, 56vw, 900px);
		}

		.oche.cricket,
		.oche.atc {
			--pad-w: clamp(330px, 46vw, 760px);
			--pad-now: var(--pad-w);
		}
	}

	.bar {
		grid-column: 1 / -1;
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		padding: env(safe-area-inset-top) var(--space-2) 0;
		border-bottom: 1px solid var(--line);
	}

	.home {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		min-width: var(--btn);
		min-height: var(--btn);
		padding: 0 var(--space-2);
		color: var(--chalk);
		font-size: 1.125rem;
		font-weight: 600;
		text-decoration: none;
	}

	.what {
		display: none;
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.sync {
		display: inline-flex;
		flex: 1 1 auto;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
		color: var(--muted);
		font-size: 1rem;
		white-space: nowrap;
	}

	.label {
		display: none;
	}

	.badge {
		font-weight: 700;
		color: var(--chalk);
	}

	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border: 2px solid var(--muted);
		border-radius: 50%;
	}

	.sync[data-state='saved'] .dot {
		background: var(--sisal);
		border-color: var(--sisal);
	}

	.sync[data-state='offline'] {
		color: var(--chalk);
		font-weight: 600;
	}

	.sync[data-state='offline'] .dot {
		border-color: var(--brass);
		border-style: dashed;
	}

	.mode {
		display: flex;
		flex: none;
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		overflow: hidden;
	}

	.mode button {
		min-width: 56px;
		min-height: calc(var(--btn) - 4px);
		padding: 0 var(--space-2);
		border: 0;
		background: transparent;
		font-size: 1rem;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		white-space: nowrap;
	}

	.mode button[aria-pressed='true'] {
		background: var(--chalk);
		color: var(--slate);
	}

	.leave {
		flex: none;
		min-width: var(--btn);
		min-height: var(--btn);
		padding: 0;
		border-color: transparent;
		color: var(--muted);
	}

	.long {
		display: none;
	}

	@media (max-width: 359px) {
		.mode button {
			padding: 0 4px;
			font-size: 0.875rem;
		}
	}

	@media (min-width: 520px) {
		.long {
			display: inline;
		}

		.label {
			display: inline;
		}

		.badge {
			display: none;
		}

		.mode button {
			min-width: 76px;
			padding: 0 var(--space-3);
			font-size: 1.0625rem;
		}
	}

	@media (min-width: 960px) {
		.what {
			display: block;
		}

		.sync {
			flex: none;
		}

		.mode button {
			min-width: 88px;
			font-size: 1.125rem;
		}
	}

	.more {
		flex: none;
	}

	/* Opens under the bar and scrolls by itself on low screens. */
	.menu {
		position: absolute;
		top: 100%;
		right: var(--space-2);
		z-index: 3;
		width: 34rem;
		max-width: calc(100vw - 16px);
		max-height: calc(var(--vh) * 100 - var(--bar-h) - 12px);
		padding: var(--space-4);
		overflow-y: auto;
		border: 2px solid var(--line);
		border-top: 0;
		background: var(--slate-2);
		font-size: 1rem;
	}

	.finish {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.finish.split {
		margin-top: var(--space-4);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}

	.finish p {
		flex: 1 1 100%;
	}

	.finish .btn {
		min-height: 44px;
		padding: 0 var(--space-4);
		font-size: 1rem;
	}

	.left {
		position: relative;
		display: flex;
		flex-direction: column;
		min-height: 0;
		min-width: 0;
		padding-top: var(--space-1);
	}

	.left > :global(.board) {
		flex: 1 1 0;
	}

	.right {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		min-height: 0;
		min-width: 0;
		padding: var(--space-2) var(--space-2) var(--space-2);
	}

	.keypad,
	.onward {
		grid-area: 1 / 1;
		min-width: 0;
		min-height: 0;
	}

	.covered {
		visibility: hidden;
	}

	@media (min-aspect-ratio: 5/4) {
		.right {
			padding: var(--space-2) var(--space-3) var(--space-2) var(--space-1);
		}
	}

	.done {
		grid-column: 1 / -1;
		grid-row: 2 / -1;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
	}

	.ended {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: var(--space-4);
		max-width: 28rem;
		height: 100%;
		padding: var(--space-3);
		font-size: 1.125rem;
	}

	/* Bust, leg won and 180 cover the scoreboard, never the keypad, and let touches through. */
	.flash {
		position: absolute;
		top: var(--space-1);
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-width: 0;
		padding: var(--space-3) var(--pad-r) var(--space-3) var(--pad-l);
		overflow: hidden;
		pointer-events: none;
	}

	.word {
		font-size: clamp(3rem, min(calc(var(--vh) * 20), calc(var(--bw) / 2.5)), 12rem);
		font-weight: 800;
		line-height: 0.95;
		letter-spacing: -0.03em;
	}

	/* Two words where X01 shows one figure. */
	.cricket .max .word {
		font-size: clamp(2.5rem, min(calc(var(--vh) * 18), calc(var(--bw) / 5)), 11rem);
	}

	.word.name {
		font-size: clamp(2rem, min(calc(var(--vh) * 11), calc(var(--bw) / 7)), 7rem);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tally {
		margin-left: var(--space-2);
		font-weight: 800;
	}

	.sub {
		margin-top: var(--space-2);
		font-size: clamp(1rem, min(calc(var(--vh) * 3.4), calc(var(--bw) / 14)), 2rem);
		font-weight: 600;
		overflow-wrap: break-word;
	}

	.sub.co {
		margin-top: var(--space-1);
	}

	.bust {
		background: var(--slate);
		border-left: var(--bar-w) solid var(--flight);
	}

	.bust .word {
		color: var(--flight);
		animation: shake 300ms ease-in-out;
	}

	@keyframes shake {
		0%,
		100% {
			transform: none;
		}
		20% {
			transform: translate3d(-4%, 0, 0);
		}
		40% {
			transform: translate3d(4%, 0, 0);
		}
		60% {
			transform: translate3d(-3%, 0, 0);
		}
		80% {
			transform: translate3d(2%, 0, 0);
		}
	}

	.leg {
		background: var(--brass);
		color: var(--slate);
		animation: sweep 420ms cubic-bezier(0.2, 0.7, 0.2, 1);
	}

	@keyframes sweep {
		from {
			clip-path: inset(0 100% 0 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}

	/* 180: a brief brass moment; any input skips it. */
	.max {
		align-items: center;
		background: var(--slate);
		border-left: var(--bar-w) solid var(--brass);
		text-align: center;
	}

	.max .word {
		color: var(--brass);
		font-size: clamp(4rem, min(calc(var(--vh) * 26), calc(var(--bw) / 2.2)), 16rem);
		animation: slam 260ms ease-out;
	}

	@keyframes slam {
		from {
			opacity: 0;
			transform: scale(0.9);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	.toast {
		position: absolute;
		right: var(--space-2);
		bottom: var(--space-2);
		left: var(--space-2);
		z-index: 2;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		max-width: 44rem;
		padding: var(--space-2) var(--space-3);
		border-left: 6px solid var(--brass);
		background: var(--slate-2);
		font-size: 1rem;
	}

	.toast .btn {
		min-height: 44px;
		padding: 0 var(--space-4);
	}

	.state {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		max-width: 38rem;
		padding: var(--space-6) var(--space-4);
	}

	.state h1 {
		font-size: 2rem;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	@media (prefers-reduced-motion: reduce) {
		.bust .word,
		.max .word,
		.leg {
			animation: none;
		}
	}
</style>
