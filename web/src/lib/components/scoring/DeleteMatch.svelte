<script lang="ts">
	import { goto } from '$app/navigation';
	import { canDeleteMatch, deleteMatch } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import { forgetMatch } from '#lib/scoring/saved.ts';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';
	import { session } from '#lib/session.svelte.ts';

	let { scorer }: { scorer: Scorer } = $props();

	async function remove(): Promise<string | null> {
		if (scorer.queued > 0) return 'Some throws are still being saved. Try again in a moment.';
		const problem = await deleteMatch(scorer.match!.id);
		if (problem === null) {
			forgetMatch(scorer.match!.id);
			await goto(href('/'), { replaceState: true });
		}
		return problem;
	}
</script>

{#if scorer.match && canDeleteMatch(scorer.match, session.user)}
	<ConfirmAction
		label="Delete match"
		question="Delete this match? It also disappears from everyone's statistics."
		confirmLabel="Delete match"
		onconfirm={remove}
	/>
{/if}
