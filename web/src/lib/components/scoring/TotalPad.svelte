<script lang="ts">
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import Key from './Key.svelte';
	import UndoIcon from './UndoIcon.svelte';

	let { scorer }: { scorer: Scorer } = $props();

	// Numeric keypad order, top row first.
	const rows = [
		[7, 8, 9],
		[4, 5, 6],
		[1, 2, 3]
	];

	let check = $derived(scorer.totalCheck);
	let hint = $derived(
		!check.ok
			? (check.message ?? 'Type the total of the three darts.')
			: check.checkout
				? 'That finishes the leg.'
				: check.bust
					? 'That is a bust.'
					: ''
	);
</script>

<div class="total" role="group" aria-label="Turn total keypad">
	<div class="readout">
		<output class="value score" aria-live="polite">{scorer.digits || '0'}</output>
		<p class="hint" class:error={!check.ok && check.message !== null} aria-live="polite">{hint}</p>
	</div>
	<div class="keys">
		{#each rows as row, r (r)}
			{#each row as n (n)}
				<Key onpress={() => scorer.pressDigit(n)}>{n}</Key>
			{/each}
			{#if r === 0}
				<Key onpress={() => scorer.undo()} kind="act" label="Undo" disabled={!scorer.undoable}>
					<UndoIcon />Undo
				</Key>
			{:else if r === 1}
				<Key onpress={() => scorer.pressBackspace()} kind="act" label="Delete last digit">
					<svg
						viewBox="0 0 24 24"
						width="30"
						height="30"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						focusable="false"
					>
						<path d="M21 5H9l-6 7 6 7h12z" />
						<path d="m13 9 5 6m0-6-5 6" />
					</svg>
				</Key>
			{:else}
				<div class="enter">
					<Key onpress={() => scorer.enterTotal()} kind="main" disabled={!check.ok}>Enter</Key>
				</div>
			{/if}
		{/each}
		<div class="zero"><Key onpress={() => scorer.pressDigit(0)}>0</Key></div>
	</div>
</div>

<style>
	.total {
		display: flex;
		flex-direction: column;
		gap: var(--gap);
		height: 100%;
		max-width: 720px;
		margin: 0 auto;
	}

	.readout {
		flex: none;
		padding: 0 var(--space-2);
	}

	.value {
		display: block;
		font-size: var(--value-fs);
		font-weight: 800;
		line-height: 1;
		text-align: right;
	}

	.hint {
		min-height: 1.5em;
		margin-top: var(--space-1);
		font-size: var(--small-fs);
		font-weight: 500;
		line-height: 1.3;
		text-align: right;
	}

	.hint.error {
		padding: var(--space-1) var(--space-2);
		text-align: left;
	}

	.keys {
		display: grid;
		flex: 1 1 0;
		min-height: 0;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		grid-template-rows: repeat(4, minmax(var(--k), 1fr));
		gap: var(--gap);
	}

	.enter {
		grid-column: 4;
		grid-row: 3 / span 2;
	}

	.zero {
		grid-column: 1 / span 3;
	}
</style>
