<script lang="ts">
	/**
	 * A destructive action in two steps, inside the page: the first button only asks, the second does it.
	 * `onconfirm` resolves to null on success or to the message to show.
	 */
	let {
		label,
		question,
		confirmLabel,
		onconfirm
	}: {
		label: string;
		question: string;
		confirmLabel: string;
		onconfirm: () => Promise<string | null>;
	} = $props();

	let asking = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function confirm() {
		if (busy) return;
		busy = true;
		error = await onconfirm();
		busy = false;
		if (!error) asking = false;
	}

	function cancel() {
		asking = false;
		error = null;
	}
</script>

{#if asking}
	<div class="ask" role="group" aria-label={label}>
		<p class="q">{question}</p>
		<div class="buttons">
			<button type="button" class="btn danger" disabled={busy} onclick={confirm}>
				{busy ? 'Working...' : confirmLabel}
			</button>
			<button type="button" class="btn" disabled={busy} onclick={cancel}>Keep</button>
		</div>
		<div role="alert">
			{#if error}<p class="error">{error}</p>{/if}
		</div>
	</div>
{:else}
	<button type="button" class="btn" onclick={() => (asking = true)}>{label}</button>
{/if}

<style>
	.ask {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-3) 0 var(--space-3) var(--space-4);
		border-left: 4px solid var(--flight);
	}

	.q {
		font-size: 1.125rem;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	.danger {
		border-color: var(--flight);
		font-weight: 700;
	}

	[role='alert'] .error {
		margin: 0;
	}
</style>
