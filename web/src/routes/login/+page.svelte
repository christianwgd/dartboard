<script lang="ts">
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { goto } from '$app/navigation';
	import { href } from '#lib/base.ts';
	import { page } from '$app/state';
	import { safeNext } from '#lib/nav.ts';
	import { session } from '#lib/session.svelte.ts';

	let username = $state('');
	let password = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);

	const next = $derived(safeNext(page.url.searchParams.get('next')));

	// Someone who is already signed in has no use for this screen.
	$effect(() => {
		if (session.status === 'in') void goto(href(next), { replaceState: true });
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = null;
		error = await session.login(username.trim(), password);
		busy = false;
	}
</script>

<svelte:head>
	<title>Sign in - Dartboard</title>
</svelte:head>

<main>
	<h1><Wordmark height={72} /></h1>

	<form onsubmit={submit} novalidate>
		<label class="field">
			<span>Username</span>
			<input
				name="username"
				type="text"
				autocomplete="username"
				autocapitalize="none"
				autocorrect="off"
				spellcheck="false"
				enterkeyhint="next"
				required
				bind:value={username}
			/>
		</label>

		<label class="field">
			<span>Password</span>
			<input
				name="password"
				type="password"
				autocomplete="current-password"
				enterkeyhint="go"
				required
				bind:value={password}
			/>
		</label>

		<div class="message" role="alert">
			{#if error}
				<p class="error">{error}</p>
			{/if}
		</div>

		<button class="btn btn-main" type="submit" disabled={busy || !username || !password}>
			{busy ? 'Signing in...' : 'Sign in'}
		</button>
	</form>
</main>

<style>
	main {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		justify-content: center;
		width: 100%;
		max-width: 30rem;
		margin: 0 auto;
		padding: var(--space-6) var(--space-5);
	}

	h1 {
		margin-bottom: var(--space-6);
		font-size: clamp(3.5rem, 14vw, 6rem);
		font-weight: 800;
		letter-spacing: -0.035em;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.message {
		min-height: 0;
	}

	.message p {
		margin: 0;
	}

	button {
		min-height: 64px;
		font-size: 1.25rem;
	}
</style>
