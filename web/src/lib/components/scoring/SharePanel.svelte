<script lang="ts">
	import { encode } from 'uqr';
	import { href } from '#lib/base.ts';
	import type { Scorer } from '#lib/scoring/scorer.svelte.ts';

	let { scorer }: { scorer: Scorer } = $props();

	let busy = $state(false);
	let copied = $state(false);
	let field = $state<HTMLInputElement>();
	let url = $derived(scorer.link ? `${location.origin}${href(`/watch/${scorer.link}`)}` : '');
	let code = $derived.by(() => {
		if (!url) return null;
		const { data, size } = encode(url, { border: 2 });
		const path = data
			.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')))
			.join('');
		return { path, size };
	});

	async function run(action: () => Promise<void>) {
		if (busy) return;
		busy = true;
		copied = false;
		await action();
		busy = false;
	}

	async function copy() {
		// The clipboard API needs https, which a board at home often does not have.
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
		} catch {
			field?.select();
			// If this fails too, the link stays selected and can be copied by hand.
			copied = document.execCommand('copy');
		}
	}
</script>

<section class="share" aria-labelledby="share-title">
	<h2 id="share-title">Let others watch</h2>
	{#if code}
		<div class="body">
			<svg
				class="qr"
				viewBox="0 0 {code.size} {code.size}"
				role="img"
				aria-label="QR code of the link"
			>
				<rect width={code.size} height={code.size} fill="#fff" />
				<path d={code.path} fill="#000" shape-rendering="crispEdges" />
			</svg>
			<div class="side">
				<p>
					Scan this, or open the link on the other screen. Whoever has it can watch, but not score.
				</p>
				<input
					bind:this={field}
					type="text"
					readonly
					value={url}
					aria-label="Watch link"
					onfocus={() => field?.select()}
				/>
				<div class="row">
					<button class="btn" type="button" onclick={copy}>
						{copied ? 'Copied' : 'Copy link'}
					</button>
					<button
						class="btn"
						type="button"
						disabled={busy}
						onclick={() => run(() => scorer.unshare())}
					>
						Stop sharing
					</button>
				</div>
			</div>
		</div>
	{:else}
		<p>Make a link that shows this match live on a TV, computer or phone. No account needed.</p>
		<button class="btn" type="button" disabled={busy} onclick={() => run(() => scorer.share())}>
			Create link
		</button>
	{/if}
</section>

<style>
	.share {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-3);
		font-size: 1rem;
		line-height: 1.4;
	}

	h2 {
		font-size: 1.25rem;
	}

	.body {
		display: flex;
		gap: var(--space-4);
		width: 100%;
	}

	.qr {
		flex: none;
		width: 168px;
		height: 168px;
		border-radius: var(--radius-panel);
	}

	.side {
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}

	input {
		width: 100%;
		min-height: 44px;
		padding: 0 var(--space-3);
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: var(--slate);
		color: var(--chalk);
		font: inherit;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.btn {
		min-height: 44px;
		padding: 0 var(--space-4);
		font-size: 1rem;
	}

	@media (max-width: 520px) {
		.body {
			flex-direction: column;
		}
	}
</style>
