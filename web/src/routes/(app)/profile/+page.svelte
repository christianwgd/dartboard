<script lang="ts">
	import { goto } from '$app/navigation';
	import { href } from '#lib/base.ts';
	import { onMount } from 'svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { session } from '#lib/session.svelte.ts';
	import { themeState } from '#lib/theme.svelte.ts';
	import type { Preference } from '#lib/theme.ts';

	const themes: { id: Preference; label: string }[] = [
		{ id: 'auto', label: 'Auto' },
		{ id: 'dark', label: 'Pub' },
		{ id: 'light', label: 'Day' }
	];

	let nickname = $state(session.user?.player?.nickname ?? '');
	let saving = $state(false);
	let saved = $state(false);
	let error = $state<string | null>(null);
	let version = $state<string | null>(null);

	onMount(() => {
		fetch('/healthz')
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { version?: string } | null) => {
				version = data?.version ?? null;
			})
			.catch(() => {});
	});

	async function saveNickname(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		saving = true;
		saved = false;
		error = await session.setNickname(nickname);
		saving = false;
		if (!error) {
			saved = true;
			nickname = session.user?.player?.nickname ?? '';
		}
	}

	async function signOut() {
		await session.logout();
		await goto(href('/login'), { replaceState: true });
	}
</script>

<svelte:head>
	<title>Profile - Dartboard</title>
</svelte:head>

<div class="page">
	<h1>Profile</h1>

	{#if session.user}
		<div class="who">
			<Avatar name={session.displayName} url={session.user.player?.avatarUrl} size={72} />
			<div>
				<p class="display">{session.displayName}</p>
				<p class="username">Signed in as {session.user.username}</p>
			</div>
		</div>

		<section aria-labelledby="nickname-title">
			<h2 id="nickname-title">Nickname</h2>
			{#if session.user.player}
				<form onsubmit={saveNickname}>
					<label class="field">
						<span>The name other players see</span>
						<input
							type="text"
							maxlength="50"
							autocomplete="off"
							enterkeyhint="done"
							bind:value={nickname}
							oninput={() => (saved = false)}
						/>
					</label>
					<button class="btn" type="submit" disabled={saving}>
						{saving ? 'Saving...' : 'Save nickname'}
					</button>
				</form>
				<div role="status">
					{#if saved}<p class="ok">Nickname saved.</p>{/if}
					{#if error}<p class="error">{error}</p>{/if}
				</div>
			{:else}
				<p class="hint">
					This account has no player yet, so there is no nickname to change. An admin can link one.
				</p>
			{/if}
		</section>

		<section aria-labelledby="theme-title">
			<h2 id="theme-title">Colours</h2>
			<div class="choice" role="group" aria-labelledby="theme-title">
				{#each themes as option (option.id)}
					<button
						type="button"
						class="btn"
						class:on={themeState.preference === option.id}
						aria-pressed={themeState.preference === option.id}
						onclick={() => themeState.set(option.id)}
					>
						{option.label}
					</button>
				{/each}
			</div>
			<p class="hint">
				Auto follows the light or dark setting of this device. Pub is the dark slate. Day is light,
				for bright rooms.
			</p>
		</section>

		<section>
			<button class="btn" type="button" onclick={signOut}>Sign out</button>
			{#if version}<p class="hint version">
					Server version <span class="num">{version}</span>
				</p>{/if}
		</section>
	{/if}
</div>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		margin-bottom: var(--space-6);
	}

	.display {
		font-family: var(--font-display);
		font-size: 1.75rem;
		font-weight: 700;
	}

	.username,
	.hint {
		color: var(--muted);
		font-size: 1.125rem;
	}

	section {
		max-width: 30rem;
		margin-bottom: var(--space-6);
	}

	h2 {
		margin-bottom: var(--space-4);
		font-size: 1.5rem;
	}

	form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-4);
	}

	form .field {
		width: 100%;
	}

	.ok {
		margin-top: var(--space-3);
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--sisal);
	}

	[role='status'] .error {
		margin-top: var(--space-3);
	}

	.choice {
		display: flex;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}

	.choice .btn {
		flex: 1 1 0;
	}

	/* The chosen theme is marked by a brass border and a heavy label, not by colour alone. */
	.choice .btn.on {
		border-color: var(--brass);
		color: var(--brass);
		font-weight: 800;
		box-shadow: inset 0 -4px 0 var(--brass);
	}

	.version {
		margin-top: var(--space-4);
	}
</style>
