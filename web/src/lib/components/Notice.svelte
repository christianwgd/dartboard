<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children, action }: { title: string; children: Snippet; action?: Snippet } =
		$props();
</script>

<div class="notice">
	<h2>{title}</h2>
	<p>{@render children()}</p>
	{#if action}
		<div class="action">{@render action()}</div>
	{/if}
</div>

<style>
	.notice {
		max-width: 34rem;
		padding: var(--space-4) 0 var(--space-4) var(--space-5);
		border-left: 4px solid var(--brass);
	}

	h2 {
		font-size: 1.5rem;
		margin-bottom: var(--space-2);
	}

	p {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.action {
		margin-top: var(--space-4);
	}
</style>
