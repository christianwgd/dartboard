<script lang="ts">
	import { themeState } from '#lib/theme.svelte.ts';
	import { nextPreference, type Preference } from '#lib/theme.ts';

	const names: Record<Preference, string> = { auto: 'Auto', dark: 'Pub', light: 'Day' };

	let label = $derived(
		`Colours: ${names[themeState.preference]}. Switch to ${names[nextPreference(themeState.preference)]}.`
	);
</script>

<button type="button" class="switch" aria-label={label} onclick={() => themeState.cycle()}>
	<svg
		viewBox="0 0 24 24"
		width="28"
		height="28"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		focusable="false"
	>
		{#if themeState.preference === 'dark'}
			<!-- Pub: a half moon. -->
			<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
		{:else if themeState.preference === 'light'}
			<!-- Day: a sun. -->
			<circle cx="12" cy="12" r="4" />
			<path
				d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"
			/>
		{:else}
			<!-- Auto: a circle split into dark and light halves. -->
			<circle cx="12" cy="12" r="8.5" />
			<path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
		{/if}
	</svg>
</button>

<style>
	.switch {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: var(--btn, 56px);
		height: var(--btn, 56px);
		padding: 0;
		border: 0;
		background: none;
		color: var(--chalk);
		cursor: pointer;
	}

	.switch:active {
		color: var(--brass);
	}
</style>
