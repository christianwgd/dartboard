<script lang="ts">
	// The scoreboard of Around the Clock: the number everyone is on, and how far round they are. It
	// fills the room it is given, so the scoring screen and the watch page share it.
	import type { MatchOut } from '#lib/api/matches.ts';
	import { atcStart, atcTarget, isAtc } from '#lib/engine/atc.ts';
	import type { MatchView } from '#lib/engine/match.ts';
	import type { SeatStats } from '#lib/scoring/model.ts';
	import { atcLayout } from './atclayout.ts';
	import Starter from './Starter.svelte';

	let { match, view, stats }: { match: MatchOut; view: MatchView; stats: SeatStats[] } = $props();

	let box = $state({ w: 0, h: 0 });
	let seats = $derived(match.players.length);
	let config = $derived(isAtc(match.config) ? match.config : null);
	let steps = $derived(config ? atcStart(config) : 0);
	let setsPlayed = $derived(match.config.setsToWin !== null);
	let legsPlayed = $derived(setsPlayed || match.config.legsToWin > 1);
	let size = $derived(atcLayout(box.w, box.h, seats));

	function measure(node: HTMLElement) {
		const read = () => {
			const { clientWidth: w, clientHeight: h } = node;
			if (w !== box.w || h !== box.h) box = { w, h };
		};
		read();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(read);
		observer.observe(node);
		return () => observer.disconnect();
	}

	function figure(left: number): string {
		const number = config && atcTarget(config, left);
		if (!number) return 'Done';
		return number === 25 ? 'Bull' : String(number);
	}
</script>

<div class="room" {@attach measure}>
	{#if box.h > 0 && config}
		<ul
			class:flat={size.flat}
			style:--cols={size.cols}
			style:--rows={size.rows}
			style:--unit="{size.unit}px"
			style:--figure="{size.figure}px"
			style:--lines={size.lines}
		>
			{#each match.players as player (player.seat)}
				{@const s = view.seats[player.seat]}
				{@const up = match.status === 'live' && view.currentSeat === player.seat}
				{@const done = steps - s.liveRemaining}
				{@const now = figure(s.liveRemaining)}
				<li class="player" class:up aria-current={up}>
					<p class="name">
						<span class="text">{player.displayName}</span>
						{#if seats > 1 && view.legStarter === player.seat}<Starter />{/if}
					</p>
					<p class="now score" class:word={now.length > 2}>{now}</p>
					<p class="more">
						{#if setsPlayed}<span>Sets&nbsp;<b class="num">{s.sets}</b></span>{/if}
						{#if legsPlayed}<span>Legs&nbsp;<b class="num">{s.legs}</b></span>{/if}
						<span title="Darts that hit in this match">
							Match hit rate&nbsp;<b class="num">{Math.round(stats[player.seat].average)}%</b>
						</span>
					</p>
					<div class="way" role="img" aria-label="{done} of {steps} hit">
						{#each Array.from({ length: steps }, (_, i) => i) as i (i)}
							<span class:hit={i < done} class:next={i === done}></span>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.room {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
	}

	ul {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: grid;
		grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.player {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr) auto auto;
		align-items: center;
		min-width: 0;
		min-height: 0;
		padding: calc(var(--unit) * 0.6) var(--unit) calc(var(--unit) * 0.5);
		overflow: hidden;
		border-right: 1px solid var(--line);
		border-bottom: 1px solid var(--line);
		transition: background-color 180ms ease-out;
	}

	.flat .player {
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: minmax(0, 1fr) minmax(0, 1fr) auto;
		column-gap: var(--unit);
	}

	/* Whose turn it is: a lit panel with the brass bar the other games use. */
	.up {
		background: var(--slate-2);
	}

	.player::before {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		left: 0;
		height: 4px;
		background: var(--brass);
		opacity: 0;
		transform: scaleX(0.3);
		transition:
			opacity 180ms ease-out,
			transform 220ms ease-out;
	}

	.player.up::before {
		opacity: 1;
		transform: none;
	}

	.name {
		display: flex;
		align-items: center;
		gap: 0.35em;
		min-width: 0;
		--starter: max(6px, 0.38em);
		font-family: var(--font-display);
		font-size: calc(var(--unit) * 1.5);
		font-weight: 700;
		line-height: 1.2;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.now {
		font-size: var(--figure);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.03em;
		white-space: nowrap;
	}

	.now.word {
		font-size: calc(var(--figure) * 0.52);
	}

	.flat .now {
		grid-area: 1 / 2 / 3 / 3;
		min-width: calc(var(--figure) * 1.25);
		text-align: right;
	}

	.player:not(.up) .now {
		opacity: 0.72;
	}

	/* What does not fit on the line wraps out of sight: legs stay, the hit rate goes first. */
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: calc(var(--unit) * 0.8);
		max-height: calc(var(--unit) * 1.6 * var(--lines));
		overflow: hidden;
		color: var(--muted);
		font-size: var(--unit);
		line-height: 1.6;
		white-space: nowrap;
	}

	.flat .more {
		align-self: start;
	}

	.more b {
		color: var(--chalk);
	}

	.way {
		display: flex;
		grid-column: 1 / -1;
		gap: clamp(1px, calc(var(--unit) * 0.12), 4px);
		height: max(5px, calc(var(--unit) * 0.55));
		margin-top: calc(var(--unit) * 0.3);
	}

	.way span {
		flex: 1 1 0;
		border-radius: 1px;
		background: var(--line);
		transition: background-color 180ms ease-out;
	}

	.way .hit {
		background: var(--chalk);
	}

	.player:not(.up) .hit {
		opacity: 0.6;
	}

	.up .next {
		background: var(--brass);
	}
</style>
