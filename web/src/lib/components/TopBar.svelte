<script lang="ts">
	import { href } from '#lib/base.ts';
	import { session } from '#lib/session.svelte.ts';
	import Avatar from './Avatar.svelte';
	import ThemeSwitch from './ThemeSwitch.svelte';
	import Wordmark from './Wordmark.svelte';
</script>

<header>
	<a class="mark" href={href('/')}><Wordmark height={28} /></a>
	<div class="end">
		<ThemeSwitch />
		{#if session.user}
			<a class="me" href={href('/profile')} aria-label="Profile of {session.displayName}">
				<span class="name">{session.displayName}</span>
				<Avatar name={session.displayName} url={session.user.player?.avatarUrl} size={40} />
			</a>
		{/if}
	</div>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 64px;
		padding: env(safe-area-inset-top) var(--space-5) 0;
		border-bottom: 1px solid var(--line);
	}

	.end {
		display: flex;
		align-items: center;
	}

	.mark {
		display: inline-flex;
		align-items: center;
		min-height: 56px;
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--chalk);
		text-decoration: none;
	}

	.me {
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		padding: 0 var(--space-2) 0 var(--space-4);
		color: var(--chalk);
		text-decoration: none;
		font-size: 1.125rem;
		font-weight: 500;
	}

	.name {
		max-width: 16rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
