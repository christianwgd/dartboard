<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { keepAwake } from '#lib/awake.ts';
	import { href } from '#lib/base.ts';
	import BoardPad from '#lib/components/scoring/BoardPad.svelte';
	import ThemeSwitch from '#lib/components/ThemeSwitch.svelte';
	import Board from '#lib/components/watch/Board.svelte';
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { FINISHES, NUMBER_DARTS, type Progress } from '#lib/engine/training.ts';
	import { again, Run } from '#lib/training/run.svelte.ts';
	import { saveRun, type SavedRun } from '#lib/training/saved.ts';
	import { fieldLabel, title } from '#lib/training/view.ts';
	import HitPad from './HitPad.svelte';
	import Result from './Result.svelte';

	let { saved }: { saved: SavedRun } = $props();

	/** How long the board keeps showing a turn that is over. */
	const HOLD_MS = 1100;

	const run = new Run(untrack(() => saved));
	let innerHeight = $state(0);
	let showRoute = $state(false);
	let holding = $state(false);

	onMount(() => keepAwake(() => {}));

	let drill = $derived(run.saved.drill);
	// After the last dart of a turn its darts stay on the board for a moment. The next dart ends that.
	let rounds = $derived(run.state.rounds.length);
	let before = untrack(() => run.state.rounds.length);
	$effect(() => {
		const grown = rounds > before;
		before = rounds;
		holding = grown;
		if (!grown) return;
		const timer = setTimeout(() => (holding = false), HOLD_MS);
		return () => clearTimeout(timer);
	});
	let held = $derived(holding && run.last !== null && run.round.darts.length === 0);
	let shown = $derived(held ? run.last! : run.round);
	let hits = $derived(
		shown.darts.map((dart, i) => ({ key: `${rounds - (held ? 1 : 0)}.${i}`, dart }))
	);
	let aim = $derived.by(() => {
		if (drill.name === 'number') {
			const { target, ring } = drill;
			return { segment: target, doubles: ring === 'double', trebles: ring === 'treble' };
		}
		if (drill.name === 'bobs27') return { segment: shown.target, doubles: true };
		const next = showRoute && !held ? run.route?.[0] : null;
		return next
			? {
					segment: next.segment,
					doubles: next.multiplier === 2,
					trebles: next.multiplier === 3
				}
			: null;
	});

	let target = $derived.by(() => {
		if (drill.name === 'checkout') return `${run.state.left}`;
		return drill.name === 'bobs27' ? fieldLabel(`D${run.round.target}`) : fieldLabel(run.variant);
	});
	let place = $derived.by(() => {
		if (drill.name === 'bobs27') return { label: 'Double', now: rounds, of: 21 };
		if (drill.name === 'checkout') return { label: 'Finish', now: rounds, of: FINISHES };
		return { label: 'Dart', now: run.state.thrown + 1, of: NUMBER_DARTS };
	});
	/** What the turn before did. */
	let news = $derived.by(() => {
		const last = run.last;
		if (!last) return '';
		if (drill.name === 'checkout') return `${last.target} ${last.hits ? 'made' : 'missed'}`;
		const field = drill.name === 'bobs27' ? fieldLabel(`D${last.target}`) : 'Last turn';
		return `${field}: ${last.change > 0 ? '+' : ''}${last.change}`;
	});

	function facts(state: Progress) {
		if (drill.name === 'checkout') return [{ label: 'Made', value: state.score }];
		if (drill.name === 'number' && drill.ring !== 'any')
			return [{ label: 'Hits', value: state.hits }];
		return [
			{ label: 'Score', value: state.score },
			{ label: 'Hits', value: state.hits }
		];
	}

	function restart() {
		const next = again(run.saved, run.state.score);
		run.saved = next;
		saveRun(next);
	}

	function leave() {
		void goto(href('/training'));
	}
</script>

<svelte:window bind:innerHeight />

<svelte:head>
	<title>{title(drill.name, run.variant)} - Dartboard</title>
</svelte:head>

<div class="oche" style:--vh={innerHeight > 0 ? `${innerHeight / 100}px` : undefined}>
	<header>
		<a class="back" href={href('/training')} aria-label="Back to training">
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
		</a>
		<p class="name">{title(drill.name, run.variant)}</p>
		<p class="who">{run.saved.player.name}</p>
		<ThemeSwitch />
	</header>

	{#if run.state.done}
		<main class="done"><Result {run} onagain={restart} ondone={leave} /></main>
	{:else}
		<main class="play">
			<div class="text">
				<p class="place">{place.label} <span class="num">{place.now}</span> of {place.of}</p>
				{#key `${rounds}`}
					<p class="target score" aria-live="polite">{target}</p>
				{/key}
				<ul class="darts" aria-label="Darts of this turn">
					{#each [0, 1, 2] as i (i)}
						<li class:thrown={run.round.darts[i]}>
							{run.round.darts[i] ? dartLabel(run.round.darts[i]) : ''}
						</li>
					{/each}
				</ul>
				{#if drill.name === 'checkout'}
					<button
						class="route"
						type="button"
						aria-pressed={showRoute}
						onclick={() => (showRoute = !showRoute)}
					>
						{#if showRoute}
							{run.route?.map(dartLabel).join(' ') ?? 'No finish left'}
						{:else}
							Show the way
						{/if}
					</button>
				{/if}
				<div class="facts">
					{#each facts(run.state) as { label, value } (label)}
						<p>{label} <span class="num">{value}</span></p>
					{/each}
				</div>
				<p class="news" class:good={(run.last?.change ?? 0) > 0}>{news}</p>
			</div>
			<div class="board"><Board {hits} {aim} /></div>
		</main>
		<section class="pad" aria-label="Input">
			{#if drill.name === 'checkout'}<BoardPad scorer={run} />{:else}<HitPad {run} />{/if}
		</section>
	{/if}
</div>

<style>
	.oche {
		--vh: 1vh;
		--k: 44px;
		--gap: 8px;
		--icon: 22px;
		--bar-h: 56px;
		--key-fs: clamp(1.25rem, calc(var(--vh) * 3.4), 2.25rem);
		--act-fs: clamp(0.8125rem, calc(var(--vh) * 1.8), 1.1875rem);
		--pad-h: clamp(276px, calc(var(--vh) * 38), 520px);
		--text-fs: clamp(1rem, calc(var(--vh) * 2.4), 2rem);
		/* Three darts share the width of the text, so they follow the width of the window. */
		--dart-fs: clamp(0.75rem, min(calc(var(--vh) * 2.4), 4vw), 1.5rem);
		--target-fs: clamp(3.5rem, min(calc(var(--vh) * 14), 21vw), 9rem);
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
	}

	header {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		padding: env(safe-area-inset-top) var(--space-2) 0;
		border-bottom: 1px solid var(--line);
	}

	.back {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		color: var(--chalk);
	}

	.name {
		flex: none;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.who {
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted);
		text-align: right;
	}

	.done {
		grid-column: 1 / -1;
		grid-row: 2 / -1;
		min-height: 0;
		overflow-y: auto;
	}

	.play {
		display: flex;
		align-items: stretch;
		gap: var(--space-3);
		min-width: 0;
		min-height: 0;
		padding: var(--space-3) var(--space-4);
	}

	.text {
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		justify-content: center;
		gap: clamp(2px, calc(var(--vh) * 1), 12px);
		min-width: 0;
	}

	.board {
		flex: 1.1 1 0;
		min-width: 0;
		min-height: 0;
	}

	.place,
	.facts,
	.news {
		color: var(--muted);
		font-size: var(--text-fs);
		line-height: 1.25;
	}

	.place .num,
	.facts .num {
		color: var(--chalk);
		font-weight: 700;
	}

	.target {
		font-size: var(--target-fs);
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.03em;
		white-space: nowrap;
		animation: next 260ms ease-out;
	}

	.darts {
		display: flex;
		gap: var(--space-2);
		max-width: 20rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.darts li {
		display: flex;
		flex: 1 1 0;
		align-items: center;
		justify-content: center;
		min-width: 0;
		height: clamp(34px, calc(var(--vh) * 6), 60px);
		border: 2px dashed var(--line);
		border-radius: var(--radius-panel);
		font-family: var(--font-display);
		font-size: var(--dart-fs);
		font-weight: 700;
	}

	.darts .thrown {
		border-style: solid;
		background: var(--slate-2);
	}

	.route {
		align-self: flex-start;
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--brass);
		font-size: var(--text-fs);
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.route[aria-pressed='true'] {
		color: var(--chalk);
		font-family: var(--font-display);
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
	}

	.news {
		min-height: 1.25em;
	}

	.news.good {
		color: var(--sisal);
		font-weight: 600;
	}

	.pad {
		min-width: 0;
		min-height: 0;
		padding: var(--space-2);
	}

	/* Tall screens have room for the board below the numbers. */
	@media (max-aspect-ratio: 5/4) and (min-width: 600px) {
		.play {
			padding: var(--space-4) var(--space-5);
		}
	}

	@media (min-aspect-ratio: 5/4) {
		.oche {
			--target-fs: clamp(3rem, min(calc(var(--vh) * 18), 11vw), 11rem);
			--dart-fs: clamp(0.75rem, min(calc(var(--vh) * 4), 2vw), 1.5rem);
			grid-template-columns: minmax(0, 1fr) clamp(300px, 40vw, 620px);
			grid-template-rows: calc(var(--bar-h) + env(safe-area-inset-top, 0px)) minmax(0, 1fr);
		}
	}

	@media (max-height: 600px) {
		.oche {
			--bar-h: 48px;
			--gap: 6px;
		}

		.darts {
			gap: 4px;
		}

		.news {
			display: none;
		}
	}

	@keyframes next {
		from {
			opacity: 0;
			transform: translateX(0.12em);
		}
	}
</style>
