<script lang="ts">
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { dartPoints } from '#lib/engine/x01.ts';
	import LastTurn from './LastTurn.svelte';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';

	let { scorer }: { scorer: Scorer } = $props();

	let slots = $derived([0, 1, 2]);
	let scored = $derived(scorer.pending.reduce((sum, d) => sum + dartPoints(d), 0));
	// Alone at the board there is no row of other players to show the last turn in.
	let ownLast = $derived(
		scorer.seatCount === 1 && scorer.pending.length === 0 ? (scorer.stats[0]?.last ?? null) : null
	);
</script>

<div class="strip">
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
						aria-label="{dartLabel(d)}, {dartPoints(d)} points. Tap to change."
						onclick={() => scorer.selectChip(i)}
					>
						<span class="what">{dartLabel(d)}</span>
						<span class="pts num">{dartPoints(d)}</span>
					</button>
				{:else}
					<span class="empty" aria-hidden="true"></span>
				{/if}
				{#if scorer.ghost && scorer.ghost.slot === i}
					{#key scorer.ghost.n}
						<span class="chip ghost" aria-hidden="true">
							<span class="what">{dartLabel(scorer.ghost.dart)}</span>
							<span class="pts num">{dartPoints(scorer.ghost.dart)}</span>
						</span>
					{/key}
				{/if}
			</li>
		{/each}
	</ul>

	{#if ownLast}
		<LastTurn last={ownLast} />
	{:else if scorer.mode === 'board' || scored > 0}
		<p class="turn" class:none={scored === 0 && !scorer.complete}>
			<span class="lead">This turn</span>
			<span class="sum num" data-testid="turn-total">
				{scorer.view?.pendingResult?.isBust ? 'Bust' : scored}
			</span>
		</p>
	{/if}

	{#if scorer.suggestion}
		{@const { kind, route, leaves } = scorer.suggestion}
		<p class="finish" class:setup={kind === 'setup'}>
			<span class="lead">{kind === 'finish' ? 'Finish' : `Leave ${leaves}`}</span>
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

	.turn {
		display: flex;
		flex: none;
		align-items: baseline;
		gap: var(--space-2);
		min-width: 2.5rem;
	}

	.sum {
		font-family: var(--font-display);
		font-size: var(--facts-fs);
		font-weight: 800;
		line-height: 1;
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

	/* No finish this visit: the same darts, but quiet, so nobody takes it for a checkout. */
	.setup .out {
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--line);
		color: var(--chalk);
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

		.finish:not(.setup) .lead,
		.turn .lead {
			display: none;
		}

		.turn.none {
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
			min-width: 0;
			padding: 0 3px;
			font-size: 0.9375rem;
		}

		.setup .lead {
			font-size: 0.75rem;
			line-height: 1;
		}

		.setup .out {
			height: 23px;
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
