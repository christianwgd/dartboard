<script lang="ts">
	import '#lib/polyfills.ts';
	import '#lib/styles/fonts.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/base.css';
	import { onMount } from 'svelte';
	import { session } from '#lib/session.svelte.ts';
	import { themeState } from '#lib/theme.svelte.ts';

	let { children } = $props();

	onMount(() => {
		themeState.start();
		void session.load();
	});
</script>

{@render children()}
