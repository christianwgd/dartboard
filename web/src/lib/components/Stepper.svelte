<script lang="ts">
	let {
		label,
		value = $bindable(),
		min,
		max,
		unit
	}: { label: string; value: number; min: number; max: number; unit: string } = $props();

	const noun = $derived(value === 1 ? unit : `${unit}s`);
</script>

<div class="stepper" role="group" aria-label={label}>
	<button
		type="button"
		class="step"
		aria-label="Fewer {unit}s"
		disabled={value <= min}
		onclick={() => (value = Math.max(min, value - 1))}
	>
		&minus;
	</button>
	<span class="read" aria-live="polite">
		<span class="num">{value}</span>
		{noun}
	</span>
	<button
		type="button"
		class="step"
		aria-label="More {unit}s"
		disabled={value >= max}
		onclick={() => (value = Math.min(max, value + 1))}
	>
		+
	</button>
</div>

<style>
	.stepper {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.step {
		width: 64px;
		height: 64px;
		padding: 0;
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: transparent;
		font-family: var(--font-display);
		font-size: 2rem;
		line-height: 1;
		cursor: pointer;
	}

	.step:active:not([disabled]) {
		background: var(--slate-2);
	}

	.step[disabled] {
		color: var(--muted);
		border-style: dashed;
		cursor: not-allowed;
	}

	.read {
		min-width: 7rem;
		text-align: center;
		font-size: 1.25rem;
		color: var(--muted);
	}

	.num {
		display: inline-block;
		min-width: 1.5ch;
		margin-right: 0.15em;
		font-size: 2.25rem;
		font-weight: 700;
		color: var(--chalk);
	}
</style>
