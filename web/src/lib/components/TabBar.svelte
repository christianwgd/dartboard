<script lang="ts">
	import { base, href } from '#lib/base.ts';
	import { page } from '$app/state';
	import { session } from '#lib/session.svelte.ts';
	import Icon, { type IconName } from './Icon.svelte';

	type Tab = { href: string; label: string; icon: IconName };

	const allTabs: Tab[] = [
		{ href: '/', label: 'Home', icon: 'home' },
		{ href: '/players', label: 'Players', icon: 'players' },
		{ href: '/stats', label: 'Stats', icon: 'stats' },
		{ href: '/leagues', label: 'Leagues', icon: 'leagues' }
	];

	// Leagues are optional: the tab only exists once there is a league.
	const tabs = $derived(
		allTabs.filter((tab) => tab.href !== '/leagues' || (session.leagues?.length ?? 0) > 0)
	);

	function active(href: string): boolean {
		const path = page.url.pathname.replace(/\/$/, '') || '/';
		const target = `${base}${href}`.replace(/\/$/, '') || '/';
		return href === '/'
			? path === base || path === ''
			: path === target || path.startsWith(`${target}/`);
	}
</script>

<nav aria-label="Main">
	{#each tabs as tab (tab.href)}
		<a
			href={href(tab.href)}
			aria-current={active(tab.href) ? 'page' : undefined}
			class:active={active(tab.href)}
		>
			<Icon name={tab.icon} />
			<span>{tab.label}</span>
		</a>
	{/each}
</nav>

<style>
	nav {
		position: sticky;
		bottom: 0;
		display: flex;
		background: var(--slate);
		border-top: 1px solid var(--line);
		padding-bottom: env(safe-area-inset-bottom);
	}

	a {
		position: relative;
		flex: 1 1 0;
		min-height: 64px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		color: var(--muted);
		text-decoration: none;
		font-size: 1rem;
		font-weight: 500;
	}

	/* The active tab is told apart by a brass bar, a heavier label and brass colour. */
	a.active {
		color: var(--brass);
		font-weight: 700;
	}

	a.active::before {
		content: '';
		position: absolute;
		top: -1px;
		left: 20%;
		right: 20%;
		height: 4px;
		background: var(--brass);
		border-radius: 0 0 var(--radius-panel) var(--radius-panel);
	}

	a:active {
		background: var(--slate-2);
	}

	a:focus-visible {
		outline-offset: -6px;
	}
</style>
