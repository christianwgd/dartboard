<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { href } from '#lib/base.ts';
	import Practice from '#lib/components/training/Practice.svelte';
	import { savedRun } from '#lib/training/saved.ts';

	const saved = savedRun();

	onMount(() => {
		if (!saved) void goto(href('/training'), { replaceState: true });
	});
</script>

{#if saved}<Practice {saved} />{/if}
