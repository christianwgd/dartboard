<script lang="ts">
	import { createPlayer, type PlayerDetail } from '#lib/api/people.ts';
	import { emptyNewPlayer, newPlayerProblem, toCreateBody } from '#lib/people.ts';
	import Switch from './Switch.svelte';

	let {
		canSignIn = false,
		onadded,
		oncancel
	}: {
		/** Staff may give the new player a username and password. */
		canSignIn?: boolean;
		onadded: (player: PlayerDetail) => void;
		oncancel?: () => void;
	} = $props();

	let form = $state(emptyNewPlayer());
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		error = newPlayerProblem(form);
		if (error) return;
		busy = true;
		const result = await createPlayer(toCreateBody(form));
		busy = false;
		if (!result.ok) {
			error = result.message;
			return;
		}
		form = emptyNewPlayer();
		onadded(result.data);
	}
</script>

<form class="add" onsubmit={submit} novalidate>
	<label class="field">
		<span>Name</span>
		<input
			type="text"
			autocomplete="off"
			autocapitalize="words"
			enterkeyhint="next"
			maxlength="150"
			bind:value={form.firstName}
		/>
	</label>
	<label class="field">
		<span>Nickname (optional)</span>
		<input
			type="text"
			autocomplete="off"
			enterkeyhint={form.canSignIn ? 'next' : 'done'}
			maxlength="50"
			bind:value={form.nickname}
		/>
	</label>

	{#if canSignIn}
		<Switch label="Can sign in" bind:checked={form.canSignIn} />
		{#if form.canSignIn}
			<label class="field">
				<span>Username</span>
				<input
					type="text"
					autocomplete="off"
					autocapitalize="none"
					autocorrect="off"
					spellcheck="false"
					enterkeyhint="next"
					bind:value={form.username}
				/>
			</label>
			<label class="field">
				<span>Password</span>
				<input
					type="password"
					autocomplete="new-password"
					enterkeyhint="done"
					bind:value={form.password}
				/>
			</label>
		{/if}
	{/if}

	<div role="alert">
		{#if error}<p class="error">{error}</p>{/if}
	</div>

	<div class="buttons">
		<button class="btn btn-main" type="submit" disabled={busy}>
			{busy ? 'Adding...' : 'Add player'}
		</button>
		{#if oncancel}
			<button class="btn" type="button" onclick={oncancel}>Cancel</button>
		{/if}
	</div>
</form>

<style>
	.add {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-4);
		max-width: 30rem;
		padding: var(--space-4) 0 var(--space-4) var(--space-4);
		border-left: 4px solid var(--brass);
	}

	.add > :global(.switch) {
		align-self: flex-start;
	}

	[role='alert'] .error {
		margin: 0;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
