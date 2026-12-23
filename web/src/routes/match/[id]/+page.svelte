<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { base, href } from '#lib/base.ts';
	import Offline from '#lib/components/Offline.svelte';
	import Play from '#lib/components/scoring/Play.svelte';
	import { loginPath, withoutBase } from '#lib/nav.ts';
	import type { DemoRule } from '#lib/scoring/demo.ts';
	import { savedMatch } from '#lib/scoring/saved.ts';
	import { session } from '#lib/session.svelte.ts';

	// Signed-out visitors go to the login page and come back to this match.
	$effect(() => {
		if (session.status === 'out') {
			const here = withoutBase(page.url.pathname + page.url.search, base);
			void goto(href(loginPath(here)), { replaceState: true });
		}
	});

	// Without a connection a match goes on from the copy on this device. One condition for both, so the
	// screen stays as it is when the server is back.
	const open = $derived(
		session.status === 'in' ||
			(session.status === 'offline' && savedMatch(page.params.id ?? '') !== null)
	);

	// Development only: `?demo` (or `?demo=4` for four players) runs without an API; see scoring/demo.ts.
	// `&rule=cutthroat` plays Cricket and `&rule=multiplier` Around the Clock instead of 501.
	function demoSeats(value: string | null): number {
		if (value === null) return 0;
		return Math.min(8, Math.max(1, Number(value) || 2));
	}
</script>

{#if open}
	{#key page.params.id}
		<Play
			id={Number(page.params.id)}
			offline={session.status === 'offline'}
			demo={demoSeats(page.url.searchParams.get('demo'))}
			rule={page.url.searchParams.get('rule') as DemoRule | null}
		/>
	{/key}
{:else if session.status === 'offline'}
	<Offline />
{/if}
