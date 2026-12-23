<script lang="ts">
	// Opens the watch page of a running match on this device; shares the match if it is not yet.
	import { goto } from '$app/navigation';
	import type { MatchSummary } from '#lib/api/matches.ts';
	import { createLink } from '#lib/api/watch.ts';
	import { href } from '#lib/base.ts';
	import { lines } from '#lib/matchview.ts';

	let { match }: { match: MatchSummary } = $props();

	let state = $state<'idle' | 'busy' | 'failed'>('idle');
	let names = $derived(
		lines(match)
			.map((line) => line.name)
			.join(' v ')
	);

	async function watch() {
		state = 'busy';
		const token = await createLink(Number(match.id));
		if (token) await goto(href(`/watch/${token}`));
		state = token ? 'idle' : 'failed';
	}
</script>

<button
	class="btn"
	type="button"
	disabled={state === 'busy'}
	aria-label="Watch {names}"
	onclick={watch}
>
	{state === 'failed' ? 'Try again' : 'Watch'}
</button>

<style>
	.btn {
		flex: none;
	}
</style>
