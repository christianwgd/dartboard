<script lang="ts">
	import { untrack } from 'svelte';
	import type { PlayerBasic } from '#lib/api/people.ts';
	import {
		LEAGUE_NAME_MAX,
		canRemoveMember,
		leagueProblem,
		setManager,
		setMember,
		type LeagueDraft
	} from '#lib/people.ts';
	import Avatar from './Avatar.svelte';

	/** `onsave` resolves to null on success or to the message to show. */
	let {
		players,
		name: initialName = '',
		playerIds = [],
		managerIds = [],
		submitLabel,
		onsave
	}: {
		players: PlayerBasic[];
		name?: string;
		playerIds?: number[];
		managerIds?: number[];
		submitLabel: string;
		onsave: (body: {
			name: string;
			playerIds: number[];
			managerIds: number[];
		}) => Promise<string | null>;
	} = $props();

	// The form edits its own copy; the starting values are read once.
	let name = $state(untrack(() => initialName));
	let draft = $state<LeagueDraft>(
		untrack(() => ({ playerIds: [...playerIds], managerIds: [...managerIds] }))
	);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		error = leagueProblem(name, draft);
		if (error) return;
		busy = true;
		error = await onsave({
			name: name.trim(),
			playerIds: [...draft.playerIds],
			managerIds: [...draft.managerIds]
		});
		busy = false;
	}
</script>

<form onsubmit={submit} novalidate>
	<label class="field">
		<span>League name</span>
		<input
			type="text"
			autocomplete="off"
			autocapitalize="words"
			enterkeyhint="done"
			maxlength={LEAGUE_NAME_MAX}
			bind:value={name}
		/>
	</label>

	<fieldset>
		<legend>Members</legend>
		<p class="hint">
			Members can play league matches. Managers can change the league. Every league needs a manager.
		</p>
		<ul class="rows">
			{#each players as player (player.id)}
				{@const member = draft.playerIds.includes(player.id)}
				{@const manager = draft.managerIds.includes(player.id)}
				<li>
					<Avatar name={player.displayName} url={player.avatarUrl} size={48} />
					<span class="name">{player.displayName}</span>
					<span class="toggles">
						<button
							type="button"
							class="toggle"
							class:on={member}
							aria-pressed={member}
							disabled={member && !canRemoveMember(draft, player.id)}
							onclick={() => (draft = setMember(draft, player.id, !member))}
						>
							Member
						</button>
						<button
							type="button"
							class="toggle"
							class:on={manager}
							aria-pressed={manager}
							disabled={manager && draft.managerIds.length <= 1}
							onclick={() => (draft = setManager(draft, player.id, !manager))}
						>
							Manager
						</button>
					</span>
				</li>
			{/each}
		</ul>
	</fieldset>

	<div role="alert">
		{#if error}<p class="error">{error}</p>{/if}
	</div>

	<button class="btn btn-main" type="submit" disabled={busy}>
		{busy ? 'Saving...' : submitLabel}
	</button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-5);
		max-width: 40rem;
	}

	form .field,
	fieldset {
		width: 100%;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.hint {
		margin-bottom: var(--space-3);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.rows > li {
		flex-wrap: wrap;
	}

	.name {
		flex: 1 1 8rem;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
	}

	.toggles {
		display: flex;
		gap: var(--space-2);
	}

	.toggle {
		min-width: 6.25rem;
		min-height: 56px;
		padding: 0 var(--space-3);
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: transparent;
		font-size: 1.0625rem;
		font-weight: 600;
		cursor: pointer;
	}

	.toggle.on {
		border-color: var(--brass);
		background: var(--slate-2);
		color: var(--brass);
		font-weight: 800;
	}

	.toggle[disabled] {
		opacity: 0.75;
		cursor: not-allowed;
	}

	[role='alert'] .error {
		margin: 0;
	}
</style>
