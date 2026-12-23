<script lang="ts">
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { dartPoints } from '#lib/engine/x01.ts';
	import LastTurn from './LastTurn.svelte';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';

	let { scorer }: { scorer: Scorer } = $props();

	let slots = $derived([0, 1, 2]);
	// Only in X01 a dart is worth points.
	let points = $derived(!scorer.cricket && !scorer.atc);
	// Alone at the board there is no row of other players to show the last turn in.
	let ownLast = $derived(
		scorer.seatCount === 1 && !scorer.atc && scorer.pending.length === 0
			? (scorer.stats[0]?.last ?? null)
			: null
	);
</script>

<div class="strip" class:still={!points}>
	<ul class="darts" aria-label="Darts of this turn">
		{#each slots as i (i)}
			{@const d = scorer.pending[i]}
			<li>
				{#if d}
					<button
						type="button"
						class="chip"
						class:pop={scorer.touched}
						aria-pressed={scorer.selected === i}
						aria-label="{dartLabel(d)}{points ? `, ${dartPoints(d)} points` : ''}{scorer.atc
							? ''
							: '. Tap to change.'}"
						disabled={scorer.atc}
						onclick={() => scorer.selectChip(i)}
					>
						<span class="what">{dartLabel(d)}</span>
						{#if points}<span class="pts num">{dartPoints(d)}</span>{/if}
					</button>
				{:else}
					<span class="empty" aria-hidden="true"></span>
				{/if}
				{#if scorer.ghost && scorer.ghost.slot === i}
					{#key scorer.ghost.n}
						<span class="chip ghost" aria-hidden="true">
							<span class="what">{dartLabel(scorer.ghost.dart)}</span>
							{#if points}
								<span class="pts num">{dartPoints(scorer.ghost.dart)}</span>
							{/if}
						</span>
					{/key}
				{/if}
			</li>
		{/each}
	</ul>

	{#if ownLast}
		<LastTurn last={ownLast} />
	{:else if scorer.turnTotal !== null && scorer.pending.length > 0}
		<p class="turn num" aria-label="This turn">
			{scorer.atc ? '+' : ''}{scorer.turnTotal}
			{#if scorer.cricket}<small>{scorer.turnTotal === 1 ? 'mark' : 'marks'}</small>{/if}
		</p>
	{/if}

	{#if scorer.suggestion}
		{@const { kind, route, leaves } = scorer.suggestion}
		<p class="finish" class:setup={kind === 'setup'}>
			{#if kind === 'finish'}<span class="lead">Finish</span>{/if}
			<span
				class="route"
				role="group"
				aria-label={kind === 'finish' ? 'Checkout route' : `Setup to leave ${leaves}`}
			>
				{#each route as d, i (i)}
					<span class="out">{dartLabel(d)}</span>
				{/each}
			</span>
		</p>
	{:else if scorer.selected !== null}
		<p class="tip">Press the dart it should be.</p>
	{/if}
</div>

<style>
	.strip {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		min-height: calc(var(--chip-h) + var(--space-2) * 2);
		padding: var(--space-2) var(--pad-r) var(--space-2) var(--pad-l);
		border-top: 1px solid var(--line);
	}

	/* Nothing but the darts and their marks: one line, so the table above never changes its size. */
	.still {
		flex-wrap: nowrap;
		overflow: hidden;
	}

	.still .turn {
		min-width: 0;
		white-space: nowrap;
	}

	.darts {
		display: flex;
		flex: none;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.darts li {
		position: relative;
	}

	.chip,
	.empty {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: var(--space-1);
		min-width: var(--chip-w);
		height: var(--chip-h);
		padding: 0 var(--space-2);
		border-radius: var(--radius-key);
	}

	.chip {
		align-items: center;
		border: 2px solid var(--line);
		background: var(--slate-2);
		color: var(--chalk);
		font-family: var(--font-display);
		cursor: pointer;
		touch-action: manipulation;
	}

	.chip:disabled {
		cursor: default;
		opacity: 1;
	}

	.chip.pop {
		animation: pop 160ms ease-out;
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
		70% {
			opacity: 1;
			transform: scale(1.04);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	/* A dart taken back: the chip shrinks out above its empty slot and is gone. */
	.ghost {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		pointer-events: none;
		opacity: 0;
		animation: shrink 140ms ease-in;
	}

	@keyframes shrink {
		from {
			opacity: 1;
			transform: none;
		}
		to {
			opacity: 0;
			transform: scale(0.6);
		}
	}

	.chip[aria-pressed='true'] {
		border-color: var(--brass);
		outline: 3px solid var(--brass);
		outline-offset: 2px;
	}

	.what {
		font-size: var(--chip-fs);
		font-weight: 700;
	}

	.pts {
		font-size: var(--small-fs);
		color: var(--muted);
	}

	.empty {
		border: 2px dashed var(--line);
	}

	/* Only where the screen is too small for the facts line, which shows it otherwise. */
	.turn {
		display: var(--strip-turn, none);
		flex: none;
		min-width: 2.5rem;
		font-family: var(--font-display);
		font-size: var(--facts-fs);
		font-weight: 800;
		line-height: 1;
	}

	.turn small {
		color: var(--muted);
		font-family: var(--font-ui);
		font-size: var(--small-fs);
		font-weight: 600;
	}

	@media (max-height: 500px) {
		.turn small {
			display: none;
		}
	}

	.finish {
		display: flex;
		flex: 0 1 auto;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
	}

	.lead,
	.tip {
		font-size: var(--small-fs);
		color: var(--muted);
	}

	.route {
		display: flex;
		gap: var(--space-1);
	}

	.out {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: calc(var(--chip-w) * 0.7);
		height: calc(var(--chip-h) * 0.85);
		padding: 0 var(--space-2);
		border-radius: var(--radius-key);
		background: var(--flight);
		color: var(--slate);
		font-family: var(--font-display);
		font-size: var(--chip-fs);
		font-weight: 800;
	}

	/* No finish this visit: the darts that set one up are yellow instead of red. */
	.setup .out {
		background: var(--setup);
		color: var(--on-setup);
	}

	@media (max-width: 480px), (max-height: 500px) {
		.chip,
		.empty {
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 0;
			padding: 0 2px;
			line-height: 1.05;
		}

		.finish .lead {
			display: none;
		}

		.finish {
			flex-direction: column;
			align-items: flex-start;
			gap: 1px;
		}

		.route {
			gap: 2px;
		}

		.out {
			min-width: 34px;
			padding: 0 3px;
			font-size: 0.9375rem;
		}

		.strip {
			column-gap: var(--space-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chip.pop,
		.ghost {
			animation: none;
		}
	}
</style>
