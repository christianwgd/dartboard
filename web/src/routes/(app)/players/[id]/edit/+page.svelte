<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		deletePlayer,
		getProfile,
		removeAvatar,
		setActive,
		setLogin,
		setPassword,
		updatePlayer,
		uploadAvatar,
		type PlayerDetail
	} from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import { newPasswordProblem } from '#lib/people.ts';
	import { session } from '#lib/session.svelte.ts';
	import AvatarEditor from '#lib/components/AvatarEditor.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import DoubleChoice from '#lib/components/DoubleChoice.svelte';
	import type { FavouriteDouble } from '#lib/engine/checkout.ts';
	import Notice from '#lib/components/Notice.svelte';

	const id = $derived(Number(page.params.id));

	let player = $state<PlayerDetail | null>(null);
	let missing = $state(false);
	let failed = $state(false);

	let firstName = $state('');
	let lastName = $state('');
	let nickname = $state('');
	let favouriteDouble = $state<FavouriteDouble>(null);
	let namesBusy = $state(false);
	let namesError = $state<string | null>(null);
	let namesSaved = $state(false);

	let username = $state('');
	let password = $state('');
	let loginBusy = $state(false);
	let loginError = $state<string | null>(null);
	let loginDone = $state<string | null>(null);

	let activeError = $state<string | null>(null);
	let activeBusy = $state(false);

	function take(data: PlayerDetail) {
		player = data;
		firstName = data.firstName;
		lastName = data.lastName;
		nickname = data.nickname ?? '';
		favouriteDouble = data.favouriteDouble ?? null;
	}

	async function load() {
		failed = false;
		missing = false;
		const result = await getProfile(id);
		if (result.ok) take(result.data);
		else if (result.status === 404) missing = true;
		else if (session.user) failed = true;
	}

	onMount(load);

	async function afterOwnChange(data: PlayerDetail) {
		take(data);
		if (data.isSelf) await session.load();
	}

	async function saveNames(event: SubmitEvent) {
		event.preventDefault();
		if (namesBusy || !player) return;
		if (!firstName.trim()) {
			namesError = 'Please enter a name.';
			return;
		}
		namesBusy = true;
		namesSaved = false;
		namesError = null;
		const result = await updatePlayer(player.id, {
			firstName,
			lastName,
			nickname,
			favouriteDouble
		});
		namesBusy = false;
		if (!result.ok) {
			namesError = result.message;
			return;
		}
		namesSaved = true;
		await afterOwnChange(result.data);
	}

	async function upload(file: File): Promise<string | null> {
		if (!player) return null;
		const result = await uploadAvatar(player.id, file);
		if (!result.ok) return result.message;
		await afterOwnChange(result.data);
		return null;
	}

	async function removePicture(): Promise<string | null> {
		if (!player) return null;
		const result = await removeAvatar(player.id);
		if (!result.ok) return result.message;
		await afterOwnChange(result.data);
		return null;
	}

	async function giveLogin(event: SubmitEvent) {
		event.preventDefault();
		if (loginBusy || !player) return;
		loginError = null;
		loginDone = null;
		if (!username.trim()) {
			loginError = 'Please enter a username.';
			return;
		}
		loginError = newPasswordProblem(password);
		if (loginError) return;
		loginBusy = true;
		const result = await setLogin(player.id, username.trim(), password);
		loginBusy = false;
		if (!result.ok) {
			loginError = result.message;
			return;
		}
		take(result.data);
		username = '';
		password = '';
		loginDone = 'This player can sign in now.';
	}

	async function newPassword(event: SubmitEvent) {
		event.preventDefault();
		if (loginBusy || !player) return;
		loginError = newPasswordProblem(password);
		loginDone = null;
		if (loginError) return;
		loginBusy = true;
		const result = await setPassword(player.id, password);
		loginBusy = false;
		if (!result.ok) {
			loginError = result.message;
			return;
		}
		password = '';
		loginDone = 'The new password is set. Tell them to use it from now on.';
	}

	async function reactivate() {
		if (activeBusy || !player) return;
		activeBusy = true;
		activeError = null;
		const result = await setActive(player.id, true);
		activeBusy = false;
		if (result.ok) take(result.data);
		else activeError = result.message;
	}

	async function deactivate(): Promise<string | null> {
		if (!player) return null;
		const result = await setActive(player.id, false);
		if (!result.ok) return result.message;
		take(result.data);
		return null;
	}

	async function remove(): Promise<string | null> {
		if (!player) return null;
		const result = await deletePlayer(player.id);
		if (!result.ok) return result.message;
		await goto(href('/players'));
		return null;
	}

	const shownName = $derived(player?.displayName ?? '');
	const anything = $derived(
		player !== null &&
			(player.canEdit ||
				player.canChangeAvatar ||
				player.canSetLogin ||
				player.canSetPassword ||
				player.canDeactivate ||
				player.canDelete)
	);
</script>

<svelte:head>
	<title>{shownName ? `${shownName} - ` : ''}Players - Dartboard</title>
</svelte:head>

<div class="page">
	<p class="back"><a href={href('/players')}>&larr; Players</a></p>

	{#if player}
		<h1>{shownName}</h1>
		{#if !player.isActive}
			<p class="state">Deactivated. They cannot sign in and are hidden when picking players.</p>
		{/if}

		{#if player.canEdit}
			<section aria-labelledby="names-h">
				<h2 id="names-h">Details</h2>
				<form onsubmit={saveNames} novalidate>
					<label class="field">
						<span>First name</span>
						<input
							type="text"
							autocomplete="off"
							maxlength="150"
							bind:value={firstName}
							oninput={() => (namesSaved = false)}
						/>
					</label>
					<label class="field">
						<span>Last name</span>
						<input
							type="text"
							autocomplete="off"
							maxlength="150"
							bind:value={lastName}
							oninput={() => (namesSaved = false)}
						/>
					</label>
					<label class="field">
						<span>Nickname</span>
						<input
							type="text"
							autocomplete="off"
							maxlength="50"
							enterkeyhint="done"
							bind:value={nickname}
							oninput={() => (namesSaved = false)}
						/>
					</label>
					<DoubleChoice bind:value={favouriteDouble} onchange={() => (namesSaved = false)} />
					<button class="btn" type="submit" disabled={namesBusy}>
						{namesBusy ? 'Saving...' : 'Save'}
					</button>
					<div role="status">
						{#if namesSaved}<p class="ok">Saved.</p>{/if}
						{#if namesError}<p class="error">{namesError}</p>{/if}
					</div>
				</form>
			</section>
		{/if}

		{#if player.canChangeAvatar}
			<section aria-labelledby="pic-h">
				<h2 id="pic-h">Picture</h2>
				<AvatarEditor
					name={shownName}
					url={player.avatarUrl}
					onupload={upload}
					onremove={removePicture}
				/>
			</section>
		{/if}

		{#if player.hasLogin || player.canSetLogin}
			<section aria-labelledby="login-h">
				<h2 id="login-h">Sign-in</h2>
				{#if player.hasLogin}
					<p class="hint">
						{#if player.username}Signs in as <strong>{player.username}</strong>.{:else}This player
							can sign in.{/if}
						{#if player.isSelf}
							Change your password on your <a href={href('/profile')}>profile</a>.
						{/if}
					</p>
					{#if player.canSetPassword}
						<form onsubmit={newPassword} novalidate>
							<label class="field">
								<span>New password</span>
								<input
									type="password"
									autocomplete="new-password"
									enterkeyhint="done"
									bind:value={password}
								/>
							</label>
							<button class="btn" type="submit" disabled={loginBusy}>
								{loginBusy ? 'Saving...' : 'Set new password'}
							</button>
						</form>
					{/if}
				{:else}
					<p class="hint">
						This player has no sign-in. They can play on this device, but cannot open the app
						themselves.
					</p>
					<form onsubmit={giveLogin} novalidate>
						<label class="field">
							<span>Username</span>
							<input
								type="text"
								autocomplete="off"
								autocapitalize="none"
								autocorrect="off"
								spellcheck="false"
								enterkeyhint="next"
								bind:value={username}
							/>
						</label>
						<label class="field">
							<span>Password</span>
							<input
								type="password"
								autocomplete="new-password"
								enterkeyhint="done"
								bind:value={password}
							/>
						</label>
						<button class="btn" type="submit" disabled={loginBusy}>
							{loginBusy ? 'Saving...' : 'Allow sign-in'}
						</button>
					</form>
				{/if}
				<div role="status">
					{#if loginDone}<p class="ok">{loginDone}</p>{/if}
					{#if loginError}<p class="error">{loginError}</p>{/if}
				</div>
			</section>
		{/if}

		{#if player.canDeactivate || player.canDelete}
			<section aria-labelledby="status-h">
				<h2 id="status-h">Remove</h2>
				{#if player.canDeactivate}
					{#if player.isActive}
						<p class="hint">
							Deactivating hides {shownName} from player lists and stops them signing in. Their matches
							and statistics stay.
						</p>
						<ConfirmAction
							label="Deactivate"
							question="Deactivate {shownName}?"
							confirmLabel="Yes, deactivate"
							onconfirm={deactivate}
						/>
					{:else}
						<button class="btn" type="button" disabled={activeBusy} onclick={reactivate}>
							{activeBusy ? 'Working...' : 'Reactivate'}
						</button>
					{/if}
					<div role="alert">
						{#if activeError}<p class="error">{activeError}</p>{/if}
					</div>
				{/if}
				{#if player.canDelete}
					<div class="gap">
						<p class="hint">
							Deleting removes the player for good. It only works for someone who never played a
							match; deactivate everyone else.
						</p>
						<ConfirmAction
							label="Delete player"
							question="Delete {shownName} for good? This cannot be undone."
							confirmLabel="Yes, delete"
							onconfirm={remove}
						/>
					</div>
				{/if}
			</section>
		{/if}

		{#if !anything}
			<Notice title="Nothing to change here">
				You can change your own details and the players who cannot sign in. Staff can change
				everyone.
			</Notice>
		{/if}
	{:else if missing}
		<Notice title="Player not found">
			This player does not exist (any more).
			{#snippet action()}
				<a class="btn" href={href('/players')}>Back to players</a>
			{/snippet}
		</Notice>
	{:else if failed}
		<Notice title="Could not load the player">
			It did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{/if}
</div>

<style>
	.back {
		margin-bottom: var(--space-3);
	}

	.back a {
		display: inline-flex;
		align-items: center;
		min-height: 56px;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.state {
		margin-bottom: var(--space-5);
		padding-left: var(--space-4);
		border-left: 4px solid var(--brass);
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

	.hint {
		margin-bottom: var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.hint strong {
		color: var(--chalk);
	}

	.gap {
		margin-top: var(--space-5);
	}

	.ok {
		margin-top: var(--space-3);
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--sisal);
	}

	[role='status'] .error,
	[role='alert'] .error {
		margin-top: var(--space-3);
	}
</style>
