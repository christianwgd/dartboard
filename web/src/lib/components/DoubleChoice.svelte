<script lang="ts">
	import type { FavouriteDouble } from '#lib/engine/checkout.ts';

	let { value = $bindable(), onchange }: { value: FavouriteDouble; onchange?: () => void } =
		$props();

	const id = $props.id();
	const options: { value: FavouriteDouble; label: string }[] = [
		{ value: null, label: 'Any' },
		{ value: 20, label: 'D20' },
		{ value: 16, label: 'D16' }
	];
</script>

<div class="double" role="group" aria-labelledby={id}>
	<span class="title" {id}>Favourite double</span>
	<div class="options">
		{#each options as option (option.label)}
			<button
				type="button"
				class="btn"
				class:on={value === option.value}
				aria-pressed={value === option.value}
				onclick={() => {
					value = option.value;
					onchange?.();
				}}
			>
				{option.label}
			</button>
		{/each}
	</div>
	<p>Checkout suggestions aim for it when that is about as good.</p>
</div>

<style>
	.double {
		width: 100%;
	}

	.title {
		display: block;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.options {
		display: flex;
		gap: var(--space-3);
	}

	.btn {
		flex: 1 1 0;
	}

	.btn.on {
		border-color: var(--brass);
		color: var(--brass);
		font-weight: 800;
		box-shadow: inset 0 -4px 0 var(--brass);
	}

	p {
		margin-top: var(--space-2);
		color: var(--muted);
	}
</style>
