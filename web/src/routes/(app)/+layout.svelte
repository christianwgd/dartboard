<script lang="ts">
	import { goto } from '$app/navigation';
	import { base, href } from '#lib/base.ts';
	import { page } from '$app/state';
	import { DEMO } from '#lib/demo/flag.ts';
	import DemoBar from '#lib/components/DemoBar.svelte';
	import Offline from '#lib/components/Offline.svelte';
	import TabBar from '#lib/components/TabBar.svelte';
	import TopBar from '#lib/components/TopBar.svelte';
	import { loginPath, withoutBase } from '#lib/nav.ts';
	import { session } from '#lib/session.svelte.ts';
	import { trainee } from '#lib/training/saved.ts';

	let { children } = $props();

	$effect(() => {
		if (session.status === 'in' && session.leagues === null) void session.loadLeagues();
	});

	// Training works without a connection. One condition for both, so the page stays when the server is back.
	const open = $derived(
		session.status === 'in' ||
			(session.status === 'offline' && page.route.id === '/(app)/training' && trainee() !== null)
	);

	// Signed-out visitors go to the login page and come back to where they were headed.
	$effect(() => {
		if (session.status === 'out') {
			const here = withoutBase(page.url.pathname + page.url.search, base);
			void goto(href(loginPath(here)), { replaceState: true });
		}
	});
</script>

{#if open}
	<div class="shell">
		{#if DEMO}<DemoBar />{/if}
		<TopBar />
		<main>{@render children()}</main>
		<TabBar />
	</div>
{:else if session.status === 'offline'}
	<Offline />
{/if}

<style>
	.shell {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}

	.shell > main {
		flex: 1 1 auto;
	}
</style>
