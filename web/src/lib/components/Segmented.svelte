<script lang="ts" generics="T extends string | number">
	let {
		legend,
		name,
		options,
		value = $bindable()
	}: {
		legend: string;
		name: string;
		options: { value: T; label: string }[];
		value: T;
	} = $props();
</script>

<fieldset>
	<legend>{legend}</legend>
	<div class="seg" class:many={options.length > 4}>
		{#each options as option (option.value)}
			<label>
				<input
					type="radio"
					{name}
					value={option.value}
					checked={value === option.value}
					onchange={() => (value = option.value)}
				/>
				<span>{option.label}</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.seg {
		display: flex;
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		overflow: hidden;
	}

	label {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		display: flex;
	}

	label + label {
		border-left: 2px solid var(--line);
	}

	/* Five or more: long labels take room from the short ones, and the text is a little smaller. */
	.many label {
		flex: 1 1 auto;
	}

	.many span {
		padding: 0 6px;
		font-size: clamp(0.9375rem, 4vw, 1.25rem);
	}

	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	span {
		flex: 1 1 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 60px;
		padding: 0 var(--space-1);
		font-family: var(--font-display);
		font-size: clamp(1.0625rem, 4.6vw, 1.375rem);
		font-weight: 600;
		text-align: center;
	}

	input:checked + span {
		background: var(--chalk);
		color: var(--slate);
	}

	input:focus-visible + span {
		outline: 3px solid var(--brass);
		outline-offset: -5px;
	}
</style>
