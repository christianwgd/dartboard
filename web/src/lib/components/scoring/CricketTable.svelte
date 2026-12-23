<script lang="ts">
	// The Cricket scoreboard: one row per field, one column per player. It fills the room it is
	// given, so the scoring screen and the watch page share it.
	import type { MatchOut } from '#lib/api/matches.ts';
	import { CLOSED, FIELDS } from '#lib/engine/cricket.ts';
	import type { MatchView } from '#lib/engine/match.ts';
	import type { SeatStats } from '#lib/scoring/model.ts';
	import Counter from './Counter.svelte';
	import Starter from './Starter.svelte';

	let {
		match,
		view,
		stats,
		lively = true
	}: {
		match: MatchOut;
		view: MatchView;
		stats: SeatStats[];
		/** Draw new marks stroke by stroke; off until something happened. */
		lively?: boolean;
	} = $props();

	const STROKES = ['M5 19 19 5', 'M5 5 19 19', 'M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19'];

	let box = $state({ w: 0, h: 0 });
	let seats = $derived(match.players.length);
	// With two players the fields stand between them, as on a chalkboard.
	let columns = $derived<(number | null)[]>(
		seats === 2 ? [0, null, 1] : [null, ...match.players.map((p) => p.seat)]
	);
	let dead = $derived(FIELDS.map((_, f) => view.seats.every((s) => s.marks![f] >= CLOSED)));
	let setsPlayed = $derived(match.config.setsToWin !== null);
	let legsPlayed = $derived(setsPlayed || match.config.legsToWin > 1);

	let size = $derived.by(() => {
		const label = Math.max(34, Math.min(110, box.w * (seats === 2 ? 0.16 : 0.11)));
		const col = (box.w - label) / seats;
		// A tenth of the height is the measure for all: three for the names and points, seven for the rows.
		const unit = box.h / 10;
		const digits = Math.max(3, ...view.seats.map((s) => String(s.liveRemaining).length));
		const roomy = col >= 110;
		const name = Math.max(11, Math.min(34, unit * 0.6, col * 0.24));
		const points = Math.max(9, Math.min(130, unit * 1.45, (col * 0.84) / (digits * 0.62)));
		// Legs and marks per round share a line where it is wide enough, else each gets its own.
		const most = Math.min(24, unit * 0.45);
		const stacked = roomy && legsPlayed && col < most * (setsPlayed ? 18 : 14.5);
		const small = Math.max(10, Math.min(most, col / (roomy ? 9 : 6)));
		const head = 8 + name * 1.15 + points + small * (stacked ? 3.2 : 1.6);
		const row = Math.floor((box.h - head) / FIELDS.length) - 1;
		return {
			label,
			row,
			name,
			points,
			small,
			mark: Math.min(84, row * 0.84, col * 0.7),
			field: Math.max(12, Math.min(44, row * 0.66, label * 0.42)),
			roomy,
			stacked
		};
	});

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

	function fieldName(field: number) {
		return field === 25 ? 'Bull' : String(field);
	}
</script>

<div class="room" {@attach measure}>
	{#if box.h > 0}
		<table
			class:lively
			style:--name="{size.name}px"
			style:--points="{size.points}px"
			style:--small="{size.small}px"
			style:--mark="{size.mark}px"
			style:--field="{size.field}px"
			style:--label="{size.label}px"
		>
			<thead>
				<tr>
					{#each columns as seat (seat)}
						{#if seat === null}
							<td class="label"></td>
						{:else}
							{@const s = view.seats[seat]}
							{@const up = match.status === 'live' && view.currentSeat === seat}
							<th scope="col" class="player" class:up aria-current={up}>
								<span class="name">
									<span class="text">{match.players[seat].displayName}</span>
									{#if seats > 1 && view.legStarter === seat}<Starter />{/if}
								</span>
								<span class="points score"><Counter value={s.liveRemaining} /></span>
								<span class="more num" class:stacked={size.stacked}>
									{#if legsPlayed}
										<span>
											{#if setsPlayed}{size.roomy ? 'Sets' : 'S'}&nbsp;<b>
													{s.sets}
												</b>&ensp;{/if}{size.roomy ? 'Legs' : 'L'}&nbsp;<b>{s.legs}</b>
										</span>
									{/if}
									{#if size.roomy}
										<span title="Marks per round in this match">
											Match MPR&nbsp;{stats[seat].average.toFixed(2)}
										</span>
									{/if}
								</span>
							</th>
						{/if}
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each FIELDS as field, f (field)}
					<tr class:dead={dead[f]} style:height="{size.row}px">
						{#each columns as seat (seat)}
							{#if seat === null}
								<th scope="row" class="label score">{fieldName(field)}</th>
							{:else}
								{@const n = view.seats[seat].marks![f]}
								<td
									class="cell"
									class:up={match.status === 'live' && view.currentSeat === seat}
									class:closed={n >= CLOSED}
								>
									<svg viewBox="0 0 24 24" role="img" aria-label={n >= CLOSED ? 'closed' : `${n}`}>
										{#each STROKES.slice(0, n) as d (d)}
											<path {d} pathLength="1" />
										{/each}
									</svg>
								</td>
							{/if}
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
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

	table {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	th,
	td {
		padding: 0;
		text-align: center;
		vertical-align: middle;
	}

	.label {
		width: var(--label);
		color: var(--chalk);
		font-size: var(--field);
		font-weight: 800;
		line-height: 1;
	}

	.player {
		position: relative;
		padding: 5px 2px 2px;
		font-weight: 400;
		line-height: 1;
	}

	.player,
	.cell {
		background: transparent;
		transition: background-color 180ms ease-out;
	}

	.up {
		background: var(--slate-2);
	}

	/* Whose turn it is: the brass bar of the X01 screen, on top of the lit column. */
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

	.name,
	.points,
	.more {
		display: block;
		overflow: hidden;
		white-space: nowrap;
	}

	.name {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		--starter: max(6px, 0.38em);
		font-family: var(--font-display);
		font-size: var(--name);
		font-weight: 700;
		line-height: 1.15;
	}

	.text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.points {
		font-size: var(--points);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.02em;
	}

	.player:not(.up) .points {
		opacity: 0.72;
	}

	.more {
		color: var(--muted);
		font-size: var(--small);
		line-height: 1.6;
	}

	.more b {
		color: var(--chalk);
		font-size: 1.55em;
		line-height: 1;
	}

	.more span + span {
		margin-left: 0.7em;
	}

	.stacked span {
		display: block;
	}

	.stacked span + span {
		margin-left: 0;
	}

	tbody tr {
		border-top: 1px solid var(--line);
	}

	svg {
		display: block;
		width: var(--mark);
		height: var(--mark);
		margin: 0 auto;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--chalk);
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-dasharray: 1;
		transition: stroke 180ms ease-out;
	}

	.closed path {
		stroke: var(--brass);
	}

	.lively path {
		animation: draw 220ms ease-out backwards;
	}

	/* A treble is drawn one stroke after the other. */
	.lively path:nth-child(2) {
		animation-delay: 70ms;
	}

	.lively path:nth-child(3) {
		animation-delay: 140ms;
		animation-duration: 320ms;
	}

	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}

	/* Closed by everyone: nothing left to win here. */
	tbody .label,
	.cell svg {
		transition: opacity 240ms ease-out;
	}

	.dead .label,
	.dead svg {
		opacity: 0.32;
	}

	@media (prefers-reduced-motion: reduce) {
		.lively path {
			animation: none;
		}
	}
</style>
