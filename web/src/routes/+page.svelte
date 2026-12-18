<script lang="ts">
	import { onMount } from 'svelte';
	import { applyTheme, loadTheme, otherTheme, saveTheme, type Theme } from '#lib/theme.ts';

	let theme = $state<Theme>('pub');
	let version = $state<string | null>(null);
	let unreachable = $state(false);

	onMount(() => {
		theme = loadTheme();
		applyTheme(theme);

		fetch('/healthz')
			.then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
			.then((data: { version?: string }) => {
				version = data.version ?? null;
			})
			.catch(() => {
				unreachable = true;
			});
	});

	function toggle() {
		theme = otherTheme(theme);
		applyTheme(theme);
		saveTheme(theme);
	}
</script>

<svelte:head>
	<title>Dartboard</title>
</svelte:head>

<main>
	<button type="button" class="theme" onclick={toggle}>
		{theme === 'pub' ? 'Day' : 'Pub'} theme
	</button>

	<h1>Dartboard</h1>
	<p class="server">
		{#if version}
			Server <span class="num">{version}</span>
		{:else if unreachable}
			Server not reachable
		{:else}
			&nbsp;
		{/if}
	</p>
</main>

<style>
	main {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding: var(--space-5);
		text-align: center;
	}

	h1 {
		font-size: clamp(4rem, 18vw, 11rem);
		letter-spacing: -0.03em;
		font-variation-settings: 'wdth' 100;
	}

	.server {
		color: var(--brass);
		font-size: 1rem;
		min-height: 1.5em;
	}

	.theme {
		position: absolute;
		top: var(--space-4);
		right: var(--space-4);
		min-height: 56px;
		padding: 0 var(--space-5);
		background: transparent;
		border: 1px solid var(--slate-2);
		border-radius: var(--radius-key);
		color: var(--chalk);
		cursor: pointer;
		transition:
			background-color 120ms ease,
			border-color 120ms ease;
	}

	.theme:hover {
		border-color: var(--brass);
	}

	.theme:active {
		background: var(--slate-2);
	}
</style>
