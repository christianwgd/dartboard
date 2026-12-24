<script lang="ts">
	import { DEMO } from '#lib/demo/flag.ts';
	import { goto } from '$app/navigation';
	import { href } from '#lib/base.ts';
	import { onMount } from 'svelte';
	import { changePassword, removeAvatar, updatePlayer, uploadAvatar } from '#lib/api/people.ts';
	import AvatarEditor from '#lib/components/AvatarEditor.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import DoubleChoice from '#lib/components/DoubleChoice.svelte';
	import type { FavouriteDouble } from '#lib/engine/checkout.ts';
	import { passwordChangeProblem } from '#lib/people.ts';
	import { session } from '#lib/session.svelte.ts';
	import { themeState } from '#lib/theme.svelte.ts';
	import type { Preference } from '#lib/theme.ts';

	const themes: { id: Preference; label: string }[] = [
		{ id: 'auto', label: 'Auto' },
		{ id: 'dark', label: 'Pub' },
		{ id: 'light', label: 'Day' }
	];

	const playerId = $derived(session.user?.player?.id ?? null);

	let firstName = $state(session.user?.firstName ?? '');
	let lastName = $state(session.user?.lastName ?? '');
	let nickname = $state(session.user?.player?.nickname ?? '');
	let favouriteDouble = $state<FavouriteDouble>(session.user?.player?.favouriteDouble ?? null);
	let saving = $state(false);
	let saved = $state(false);
	let error = $state<string | null>(null);

	let current = $state('');
	let next = $state('');
	let repeat = $state('');
	let changing = $state(false);
	let changed = $state(false);
	let passwordError = $state<string | null>(null);

	let version = $state<string | null>(null);

	onMount(() => {
		if (DEMO) return;
		fetch('/healthz')
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { version?: string } | null) => {
				version = data?.version ?? null;
			})
			.catch(() => {});
	});

	async function saveDetails(event: SubmitEvent) {
		event.preventDefault();
		if (saving || playerId === null) return;
		saved = false;
		if (!firstName.trim()) {
			error = 'Please enter a name.';
			return;
		}
		saving = true;
		error = null;
		const result = await updatePlayer(playerId, {
			firstName,
			lastName,
			nickname,
			favouriteDouble
		});
		saving = false;
		if (!result.ok) {
			error = result.message;
			return;
		}
		saved = true;
		await session.load();
		firstName = result.data.firstName;
		lastName = result.data.lastName;
		nickname = result.data.nickname ?? '';
	}

	async function upload(file: File): Promise<string | null> {
		if (playerId === null) return null;
		const result = await uploadAvatar(playerId, file);
		if (!result.ok) return result.message;
		await session.load();
		return null;
	}

	async function removePicture(): Promise<string | null> {
		if (playerId === null) return null;
		const result = await removeAvatar(playerId);
		if (!result.ok) return result.message;
		await session.load();
		return null;
	}

	async function savePassword(event: SubmitEvent) {
		event.preventDefault();
		if (changing) return;
		changed = false;
		passwordError = passwordChangeProblem(current, next, repeat);
		if (passwordError) return;
		changing = true;
		const result = await changePassword(current, next);
		changing = false;
		if (!result.ok) {
			passwordError = result.message;
			return;
		}
		current = '';
		next = '';
		repeat = '';
		changed = true;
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
				<p class="username">
					{DEMO ? 'Sample player of the demo' : `Signed in as ${session.user.username}`}
				</p>
			</div>
		</div>

		{#if session.user.player && !DEMO}
			<section aria-labelledby="details-title">
				<h2 id="details-title">Your details</h2>
				<form onsubmit={saveDetails} novalidate>
					<label class="field">
						<span>First name</span>
						<input
							type="text"
							maxlength="150"
							autocomplete="given-name"
							bind:value={firstName}
							oninput={() => (saved = false)}
						/>
					</label>
					<label class="field">
						<span>Last name</span>
						<input
							type="text"
							maxlength="150"
							autocomplete="family-name"
							bind:value={lastName}
							oninput={() => (saved = false)}
						/>
					</label>
					<label class="field">
						<span>Nickname (the name other players see)</span>
						<input
							type="text"
							maxlength="50"
							autocomplete="off"
							enterkeyhint="done"
							bind:value={nickname}
							oninput={() => (saved = false)}
						/>
					</label>
					<DoubleChoice bind:value={favouriteDouble} onchange={() => (saved = false)} />
					<button class="btn" type="submit" disabled={saving}>
						{saving ? 'Saving...' : 'Save'}
					</button>
				</form>
				<div role="status">
					{#if saved}<p class="ok">Saved.</p>{/if}
					{#if error}<p class="error">{error}</p>{/if}
				</div>
			</section>

			<section aria-labelledby="picture-title">
				<h2 id="picture-title">Picture</h2>
				<AvatarEditor
					name={session.displayName}
					url={session.user.player.avatarUrl}
					onupload={upload}
					onremove={removePicture}
				/>
			</section>
		{/if}

		{#if !DEMO}<section aria-labelledby="password-title">
				<h2 id="password-title">Password</h2>
				<form onsubmit={savePassword} novalidate>
					<label class="field">
						<span>Current password</span>
						<input type="password" autocomplete="current-password" bind:value={current} />
					</label>
					<label class="field">
						<span>New password</span>
						<input type="password" autocomplete="new-password" bind:value={next} />
					</label>
					<label class="field">
						<span>New password again</span>
						<input
							type="password"
							autocomplete="new-password"
							enterkeyhint="done"
							bind:value={repeat}
						/>
					</label>
					<button class="btn" type="submit" disabled={changing}>
						{changing ? 'Saving...' : 'Change password'}
					</button>
				</form>
				<div role="status">
					{#if changed}<p class="ok">Password changed.</p>{/if}
					{#if passwordError}<p class="error">{passwordError}</p>{/if}
				</div>
			</section>{/if}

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

		{#if !DEMO}<section aria-labelledby="more-title">
				<h2 id="more-title">Leagues and admin</h2>
				<p class="hint">
					Leagues are optional: they keep standings for a group. Quick play works without one.
				</p>
				<div class="links">
					<a class="btn" href={href('/leagues/new')}>Create a league</a>
					{#if session.user.isStaff}
						<a class="btn" href={href('/matches')}>Manage matches</a>
						<a class="btn" href="/admin/" data-sveltekit-reload>Open the admin</a>
					{/if}
				</div>
			</section>

			<section>
				<button class="btn" type="button" onclick={signOut}>Sign out</button>
				{#if version}<p class="hint version">
						Server version <span class="num">{version}</span>
					</p>{/if}
			</section>{/if}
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

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	.version {
		margin-top: var(--space-4);
	}
</style>
