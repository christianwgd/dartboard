<script lang="ts">
	import { goto } from '$app/navigation';
	import { base, href } from '#lib/base.ts';
	import { page } from '$app/state';
	import TabBar from '#lib/components/TabBar.svelte';
	import TopBar from '#lib/components/TopBar.svelte';
	import { loginPath, withoutBase } from '#lib/nav.ts';
	import { session } from '#lib/session.svelte.ts';

	let { children } = $props();

	$effect(() => {
		if (session.status === 'in' && session.leagues === null) void session.loadLeagues();
	});

	// Signed-out visitors go to the login page and come back to where they were headed.
	$effect(() => {
		if (session.status === 'out') {
			const here = withoutBase(page.url.pathname + page.url.search, base);
			void goto(href(loginPath(here)), { replaceState: true });
		}
	});
</script>

{#if session.status === 'in'}
	<div class="shell">
		<TopBar />
		<main>{@render children()}</main>
		<TabBar />
	</div>
{:else if session.status === 'offline'}
	<main class="offline">
		<h1>No connection</h1>
		<p>The server cannot be reached. Check the Wi-Fi, then try again.</p>
		<button class="btn" type="button" onclick={() => session.load()}>Try again</button>
	</main>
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

	.offline {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-4);
		max-width: 34rem;
		margin: 0 auto;
		padding: var(--space-7) var(--space-5);
	}

	.offline p {
		color: var(--muted);
		font-size: 1.125rem;
	}
</style>
