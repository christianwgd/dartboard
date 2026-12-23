<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { base, href } from '#lib/base.ts';
	import Play from '#lib/components/scoring/Play.svelte';
	import { loginPath, withoutBase } from '#lib/nav.ts';
	import type { DemoRule } from '#lib/scoring/demo.ts';
	import { session } from '#lib/session.svelte.ts';

	// Signed-out visitors go to the login page and come back to this match.
	$effect(() => {
		if (session.status === 'out') {
			const here = withoutBase(page.url.pathname + page.url.search, base);
			void goto(href(loginPath(here)), { replaceState: true });
		}
	});

	// Development only: `?demo` (or `?demo=4` for four players) runs without an API; see scoring/demo.ts.
	// `&rule=cutthroat` plays Cricket and `&rule=multiplier` Around the Clock instead of 501.
	function demoSeats(value: string | null): number {
		if (value === null) return 0;
		return Math.min(8, Math.max(1, Number(value) || 2));
	}
</script>

{#if session.status === 'in'}
	{#key page.params.id}
		<Play
			id={Number(page.params.id)}
			demo={demoSeats(page.url.searchParams.get('demo'))}
			rule={page.url.searchParams.get('rule') as DemoRule | null}
		/>
	{/key}
{:else if session.status === 'offline'}
	<main class="offline">
		<h1>No connection</h1>
		<p>The server cannot be reached. Check the Wi-Fi, then try again.</p>
		<button class="btn" type="button" onclick={() => session.load()}>Try again</button>
	</main>
{/if}

<style>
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
