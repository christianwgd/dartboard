<script lang="ts">
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { FINISHES, NUMBER_DARTS } from '#lib/engine/training.ts';
	import { outbox } from '#lib/training/outbox.svelte.ts';
	import type { Run } from '#lib/training/run.svelte.ts';
	import { fieldLabel, outAt, title } from '#lib/training/view.ts';

	let { run, onagain, ondone }: { run: Run; onagain: () => void; ondone: () => void } = $props();

	let drill = $derived(run.saved.drill);
	let { score, hits, rounds, thrown } = $derived(run.state);
	let best = $derived(run.saved.best);
	let record = $derived(best !== null && score > best);
	let heading = $derived.by(() => {
		if (record) return 'New best';
		if (drill.name === 'bobs27' && score === 0) return `Out at ${outAt(score, thrown)}`;
		return 'Finished';
	});
	let detail = $derived.by(() => {
		if (drill.name === 'checkout') return `of ${FINISHES} finishes made`;
		const hit = `${hits} ${hits === 1 ? 'hit' : 'hits'} with ${thrown} darts`;
		return drill.name === 'number' && drill.ring !== 'any' ? `of ${NUMBER_DARTS} darts hit` : hit;
	});
	/** 100 darts at a whole number: how the hits split up. */
	let split = $derived.by(() => {
		if (drill.name !== 'number' || drill.ring !== 'any') return [];
		const { target } = drill;
		return (target === 25 ? [1, 2] : [1, 2, 3]).map((multiplier) => ({
			label: dartLabel({ segment: target, multiplier }),
			n: run.saved.darts.filter((d) => d.segment === target && d.multiplier === multiplier).length
		}));
	});
	let sent = $derived(
		outbox.problem || (outbox.has(run.saved.id) ? 'Kept on this device until it is sent' : 'Saved')
	);
</script>

<div class="result">
	<p class="what">{title(drill.name, run.variant)}, {run.saved.player.name}</p>
	<h1 class:record>{heading}</h1>
	<p class="score num">{score}</p>
	<p class="detail">{detail}</p>
	{#if best !== null}
		<p class="best">{record ? 'Best before' : 'Your best'} <span class="num">{best}</span></p>
	{/if}

	<div class="buttons">
		<button class="btn btn-main" type="button" onclick={onagain}>Play again</button>
		<button class="btn" type="button" onclick={ondone}>Done</button>
		<button class="btn" type="button" onclick={() => run.undo()}>Undo last dart</button>
	</div>
	<p class="sent" role="status">{sent}</p>

	{#if drill.name === 'number'}
		{#if split.length > 0}
			<ul class="grid wide">
				{#each split as { label, n } (label)}
					<li class:hit={n > 0}><span>{label}</span><b class="num">{n}</b></li>
				{/each}
			</ul>
		{/if}
	{:else}
		<ul class="grid" aria-label={drill.name === 'bobs27' ? 'Hits per double' : 'Finishes'}>
			{#each rounds as round, i (i)}
				<li class:hit={round.hits > 0}>
					<span>
						{drill.name === 'bobs27' ? fieldLabel(`D${round.target}`) : round.target}
					</span>
					<b class="num">
						{#if drill.name === 'bobs27'}{round.hits}{:else}{round.hits ? 'Made' : 'Missed'}{/if}
					</b>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.result {
		max-width: 44rem;
		margin: 0 auto;
		padding: var(--space-5);
	}

	.what,
	.detail,
	.best,
	.sent {
		color: var(--muted);
		font-size: 1.125rem;
	}

	h1 {
		margin-top: var(--space-2);
		font-size: clamp(1.75rem, 6vw, 2.5rem);
	}

	.record {
		color: var(--brass);
	}

	.score {
		font-size: clamp(5rem, 24vw, 9rem);
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.03em;
		animation: arrive 420ms cubic-bezier(0.2, 0.8, 0.3, 1.2) both;
	}

	.best .num {
		color: var(--chalk);
		font-weight: 700;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.75rem, 1fr));
		gap: var(--space-2);
		margin: var(--space-5) 0 0;
		padding: 0;
		list-style: none;
	}

	.grid.wide {
		grid-template-columns: repeat(auto-fit, minmax(4.75rem, 1fr));
	}

	.grid li {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: var(--space-2) var(--space-1);
		border: 2px solid var(--line);
		border-radius: var(--radius-panel);
		color: var(--muted);
	}

	.grid .hit {
		border-color: var(--sisal);
		color: var(--chalk);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin: var(--space-5) 0 var(--space-4);
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(0.15em) scale(0.92);
		}
	}
</style>
