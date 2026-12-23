<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Counter from './Counter.svelte';
	import LastTurn from './LastTurn.svelte';
	import Pips from './Pips.svelte';
	import Starter from './Starter.svelte';

	let { scorer, children }: { scorer: Scorer; children: Snippet } = $props();

	let match = $derived(scorer.match!);
	let view = $derived(scorer.view!);
	let active = $derived(view.currentSeat);
	let others = $derived(match.players.filter((p) => p.seat !== active));
	let seatInfo = $derived(view.seats[active]);
	let showSets = $derived(match.config.setsToWin !== null);
	let change = $derived(scorer.change);
	let digits = $derived('start' in match.config ? String(match.config.start).length : 3);

	// The score takes the room the rest leaves: the row it sits in is measured and the figure is
	// sized to fit it, so it shrinks instead of overflowing. The size depends on the number of
	// digits of the starting score, so it does not jump while the score counts down.
	let box = $state({ w: 0, h: 0 });
	let fit = $derived(
		box.h > 0 && box.w > 0
			? Math.max(24, Math.min(288, Math.floor(box.h / 0.94), Math.floor(box.w / (digits * 0.6))))
			: 0
	);

	function measure(node: HTMLElement) {
		const read = () => {
			const w = node.clientWidth;
			const h = node.clientHeight;
			if (w !== box.w || h !== box.h) box = { w, h };
		};
		read();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(read);
		observer.observe(node);
		return () => observer.disconnect();
	}

	function format(average: number): string {
		return average > 0 ? average.toFixed(1) : '0.0';
	}
</script>

<div class="board" class:crowd={others.length > 2} class:many={others.length > 4}>
	{#key active}
		<section
			class="active"
			class:slide={scorer.touched}
			aria-label="{match.players[active].displayName} to throw"
		>
			<header>
				<h2>{match.players[active].displayName}</h2>
				{#if others.length > 0 && view.legStarter === active}<Starter />{/if}
				<Pips won={seatInfo.legs} needed={match.config.legsToWin} label="Legs won" />
				{#if showSets}
					<span class="sets">Sets {seatInfo.sets}</span>
				{/if}
			</header>
			<div class="room" {@attach measure}>
				<p class="score big" style:font-size={fit > 0 ? `${fit}px` : undefined} data-testid="score">
					<Counter
						value={seatInfo.liveRemaining}
						from={change && change.seat === active ? change.from : undefined}
					/>
				</p>
			</div>
			<dl class="facts">
				<div>
					<dt>Match avg</dt>
					<dd class="num">{format(scorer.stats[active]?.average ?? 0)}</dd>
				</div>
				<div>
					<dt>Leg darts</dt>
					<dd class="num">{seatInfo.darts + view.pending.length}</dd>
				</div>
				{#if scorer.turnTotal !== null}
					<div>
						<dt>This turn</dt>
						<dd class="num" data-testid="turn-total">{scorer.turnTotal}</dd>
					</div>
				{/if}
			</dl>
		</section>
	{/key}

	{@render children()}

	<ul class="others">
		{#each others as player (player.seat)}
			{@const s = view.seats[player.seat]}
			<li>
				<span class="name">
					<span class="text">{player.displayName}</span>
					{#if view.legStarter === player.seat}<Starter />{/if}
				</span>
				<Pips won={s.legs} needed={match.config.legsToWin} label="Legs won" />
				{#if showSets}<span class="sets">Sets {s.sets}</span>{/if}
				<span class="meta num">
					<span>Match avg {format(scorer.stats[player.seat]?.average ?? 0)}</span>
					<span class="leg">Leg darts {s.darts}</span>
				</span>
				{#if scorer.stats[player.seat]?.last}
					<LastTurn last={scorer.stats[player.seat].last!} />
				{/if}
				<span class="score left">
					<Counter
						value={s.remaining}
						from={change && change.seat === player.seat ? change.from : undefined}
					/>
				</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.board {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
		min-width: 0;
		overflow: hidden;
	}

	/* Takes what the strip and the other players leave; its own content never changes that. */
	.active {
		flex: 1 1 0;
		min-height: 0;
		min-width: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr) auto;
		position: relative;
		padding: var(--space-2) var(--pad-r) var(--space-2) calc(var(--pad-l) + var(--bar-w));
		overflow: hidden;
	}

	/* A new player: the name and score fade in with a 5 px rise, and the brass bar grows back to
	   full height. Opacity and transform only, no sideways movement. */
	.active::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: var(--bar-w);
		background: var(--brass);
	}

	.active.slide::before {
		animation: bar 220ms ease-out;
	}

	.active.slide :is(header, .room, .facts) {
		animation: rise 160ms ease-out;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translate3d(0, 5px, 0);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes bar {
		from {
			transform: scaleY(0.35);
		}
		to {
			transform: none;
		}
	}

	header {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
	}

	h2 {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--name-fs);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.01em;
	}

	.sets {
		flex: none;
		font-size: var(--small-fs);
		font-weight: 600;
		color: var(--muted);
	}

	.room {
		position: relative;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
	}

	.big {
		position: absolute;
		left: -0.03em;
		bottom: 0;
		margin: 0;
		/* Until the row is measured: a size that fits most screens. */
		font-size: clamp(3rem, calc(var(--vh) * 18), 12rem);
		font-weight: 800;
		line-height: 0.94;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.facts {
		display: var(--facts, flex);
		flex-wrap: wrap;
		gap: 0 var(--space-5);
		margin: var(--space-1) 0 0;
	}

	.facts div {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}

	.facts dt {
		color: var(--muted);
		font-size: var(--small-fs);
	}

	.facts dd {
		margin: 0;
		font-size: var(--facts-fs);
		font-weight: 700;
	}

	.others {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--line);
	}

	.others li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: var(--row-h);
		padding: 0 var(--pad-r) 0 var(--pad-l);
		border-bottom: 1px solid var(--line);
		border-left: var(--bar-w) solid transparent;
		color: var(--muted);
	}

	.name {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: 1 1 0;
		min-width: 0;
		font-size: var(--row-fs);
		font-weight: 600;
		color: var(--chalk);
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: flex;
		flex: none;
		flex-direction: column;
		font-size: var(--small-fs);
		line-height: 1.2;
		text-align: right;
	}

	.left {
		position: relative;
		flex: none;
		min-width: 3ch;
		font-size: var(--left-fs);
		font-weight: 700;
		line-height: 1;
		text-align: right;
		color: var(--chalk);
		opacity: 0.85;
	}

	/* Three or more opponents: tighter rows with only the average and the last total, so names fit. */
	.crowd .others li {
		min-height: var(--row-h-crowd);
	}

	.crowd .meta {
		flex-direction: row;
		gap: var(--space-2);
		white-space: nowrap;
	}

	.crowd .leg {
		display: none;
	}

	.crowd .others {
		--last-darts: none;
		--last-dir: row-reverse;
		--last-align: baseline;
		--last-label: none;
	}

	.crowd .left {
		font-size: var(--left-fs-crowd);
	}

	/* Five or more: two columns, name and score only. */
	.many .others {
		--last-darts: none;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.many .others li:nth-child(odd) {
		border-right: 1px solid var(--line);
	}

	.many .meta,
	.many .sets {
		display: none;
	}

	@media (max-width: 1100px) {
		.many .others {
			--last: none;
		}
	}

	@media (max-width: 480px), (max-height: 500px) {
		.others {
			--last-darts: none;
		}

		.crowd .others {
			--last: none;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.crowd .others li:nth-child(odd) {
			border-right: 1px solid var(--line);
		}

		.crowd .meta,
		.crowd .sets {
			display: none;
		}
	}

	@media (max-width: 480px) {
		.facts {
			column-gap: var(--space-3);
		}

		.facts div {
			gap: var(--space-1);
		}

		.others li {
			gap: var(--space-2);
		}

		.meta {
			display: none;
		}
	}

	@media (max-width: 560px) {
		.crowd .meta,
		.sets {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.active.slide :is(header, .room, .facts),
		.active.slide::before {
			animation: none;
		}
	}
</style>
