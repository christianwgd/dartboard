<script lang="ts">
	import { avatarProblem } from '#lib/people.ts';
	import Avatar from './Avatar.svelte';

	/** Both callbacks resolve to null on success or to the message to show. */
	let {
		name,
		url = null,
		onupload,
		onremove
	}: {
		name: string;
		url?: string | null;
		onupload: (file: File) => Promise<string | null>;
		onremove: () => Promise<string | null>;
	} = $props();

	let busy = $state(false);
	let error = $state<string | null>(null);

	async function picked(event: Event) {
		const field = event.currentTarget as HTMLInputElement;
		const file = field.files?.[0];
		field.value = '';
		if (!file || busy) return;
		error = avatarProblem(file);
		if (error) return;
		busy = true;
		error = await onupload(file);
		busy = false;
	}

	async function remove() {
		if (busy) return;
		busy = true;
		error = await onremove();
		busy = false;
	}
</script>

<div class="editor">
	<Avatar {name} {url} size={96} />
	<div class="actions">
		<input
			id="avatar-file"
			class="file"
			type="file"
			accept="image/jpeg,image/png,image/gif,image/webp"
			disabled={busy}
			onchange={picked}
		/>
		<label class="btn" class:busy for="avatar-file">
			{busy ? 'Working...' : url ? 'Change picture' : 'Choose picture'}
		</label>
		{#if url}
			<button type="button" class="btn" disabled={busy} onclick={remove}>Remove picture</button>
		{/if}
	</div>
</div>
<div role="alert">
	{#if error}<p class="error">{error}</p>{/if}
</div>

<style>
	.editor {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	/* The real input stays in the page for keyboards and screen readers; the label is what people tap. */
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		opacity: 0;
	}

	.file:focus-visible + .btn {
		outline: 3px solid var(--brass);
		outline-offset: 3px;
	}

	.busy {
		cursor: progress;
		color: var(--muted);
	}

	[role='alert'] .error {
		margin-top: var(--space-3);
	}
</style>
