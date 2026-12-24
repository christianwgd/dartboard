<script lang="ts">
	import '#lib/polyfills.ts';
	import '#lib/styles/fonts.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/base.css';
	import { onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { updated } from '$app/state';
	import { session } from '#lib/session.svelte.ts';
	import { outbox } from '#lib/training/outbox.svelte.ts';
	import { themeState } from '#lib/theme.svelte.ts';

	let { children } = $props();

	onMount(() => {
		themeState.start();
		void session.load();
	});

	const SCORING = new Set(['/match/[id]', '/training/run']);
	// The server was updated: the next page opens in the new version, but never the scoring screen.
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url && !SCORING.has(to.route.id ?? '')) {
			location.href = to.url.href;
		}
	});

	// Training games finished without a connection.
	$effect(() => {
		if (session.status === 'in') void outbox.flush();
	});

	const RETRY_MS = 5000;
	$effect(() => {
		if (session.status !== 'offline') return;
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible') void session.load();
		}, RETRY_MS);
		return () => clearInterval(timer);
	});
</script>

<svelte:window
	ononline={() => {
		if (session.status === 'offline') void session.load();
		else if (session.status === 'in') void outbox.flush();
	}}
/>

{@render children()}
