<script lang="ts">
	let { label, checked = $bindable() }: { label: string; checked: boolean } = $props();
</script>

<label class="switch">
	<input type="checkbox" role="switch" bind:checked />
	<span class="track" aria-hidden="true"><span class="thumb"></span></span>
	<span class="text">{label}</span>
</label>

<style>
	.switch {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		cursor: pointer;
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

	.track {
		flex: none;
		width: 64px;
		height: 36px;
		padding: 3px;
		border: 2px solid var(--line);
		border-radius: var(--radius-round);
		transition: background-color 0.12s;
	}

	.thumb {
		display: block;
		width: 26px;
		height: 26px;
		border-radius: var(--radius-round);
		background: var(--muted);
		transition: transform 0.12s;
	}

	input:checked + .track {
		border-color: var(--brass);
		background: var(--brass);
	}

	input:checked + .track .thumb {
		transform: translateX(28px);
		background: var(--slate);
	}

	input:focus-visible + .track {
		outline: 3px solid var(--brass);
		outline-offset: 3px;
	}

	.text {
		font-size: 1.125rem;
		font-weight: 600;
	}
</style>
