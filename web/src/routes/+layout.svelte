<script lang="ts">
	import '#lib/polyfills.ts';
	import '#lib/styles/fonts.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/base.css';
	import { onMount } from 'svelte';
	import { session } from '#lib/session.svelte.ts';
	import { applyTheme, loadTheme } from '#lib/theme.ts';

	let { children } = $props();

	onMount(() => {
		applyTheme(loadTheme());
		void session.load();
	});
</script>

{@render children()}
