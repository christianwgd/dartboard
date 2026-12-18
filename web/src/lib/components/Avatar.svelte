<script lang="ts">
	import { initials } from '#lib/nav.ts';

	let {
		name,
		url = null,
		size = 40
	}: { name: string; url?: string | null; size?: number } = $props();
	let broken = $state(false);
</script>

<span
	class="avatar"
	style:width="{size}px"
	style:height="{size}px"
	style:font-size="{size * 0.4}px"
>
	{#if url && !broken}
		<img src={url} alt="" width={size} height={size} onerror={() => (broken = true)} />
	{:else}
		<span aria-hidden="true">{initials(name)}</span>
	{/if}
</span>

<style>
	.avatar {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: var(--radius-round);
		border: 2px solid var(--brass);
		background: var(--slate-2);
		color: var(--chalk);
		font-family: var(--font-display);
		font-weight: 700;
		line-height: 1;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
