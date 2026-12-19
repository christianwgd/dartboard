<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		onpress,
		children,
		label,
		kind = 'num',
		pressed,
		disabled = false
	}: {
		onpress: () => void;
		children: Snippet;
		label?: string;
		kind?: 'num' | 'double' | 'treble' | 'mod' | 'act' | 'main' | 'next';
		pressed?: boolean;
		disabled?: boolean;
	} = $props();

	// Keys react on pointerdown so the score changes the moment a finger lands. A real click with
	// detail 0 comes from the keyboard (Enter, Space) and is handled too; pointer clicks are not.
	let hit = $state(false);
	let release: ReturnType<typeof setTimeout> | undefined;

	function down(event: PointerEvent) {
		if (disabled || event.button > 0) return;
		event.preventDefault();
		onpress();
		flash();
	}

	// Press feedback does not wait for the finger to lift: it shows at once and ends after 80 ms.
	function flash() {
		hit = true;
		clearTimeout(release);
		release = setTimeout(() => (hit = false), 80);
	}

	function click(event: MouseEvent) {
		if (disabled || event.detail !== 0) return;
		onpress();
		flash();
	}
</script>

<button
	type="button"
	class="key {kind}"
	class:hit
	aria-label={label}
	aria-pressed={pressed}
	aria-disabled={disabled}
	onpointerdown={down}
	onclick={click}
	ontouchstart={() => {}}
>
	{@render children()}
</button>

<style>
	.key {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		width: 100%;
		height: 100%;
		min-width: var(--k);
		min-height: var(--k);
		padding: 0;
		border: 0;
		border-radius: var(--radius-key);
		background: var(--key);
		color: var(--chalk);
		font-family: var(--font-display);
		font-size: var(--key-fs);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1;
		cursor: pointer;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition:
			transform 80ms ease-out,
			background-color 80ms ease-out;
	}

	.double {
		background: var(--key-double);
	}

	.treble {
		background: var(--key-treble);
	}

	.key.hit,
	.key:active {
		transform: scale(0.93);
		background-color: var(--line);
	}

	.main.hit,
	.main:active {
		background-color: var(--flight);
		opacity: 0.85;
	}

	.mod,
	.act {
		flex-direction: column;
		gap: var(--space-1);
		font-family: var(--font-ui);
		font-size: var(--act-fs);
		font-weight: 600;
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--line);
	}

	.mod[aria-pressed='true'] {
		background: var(--brass);
		box-shadow: none;
		color: var(--slate);
	}

	.main {
		background: var(--flight);
		box-shadow: none;
		color: var(--slate);
		font-family: var(--font-ui);
		font-size: var(--act-fs);
	}

	.next {
		background: var(--brass);
		color: var(--slate);
		font-family: var(--font-ui);
	}

	.next.hit,
	.next:active {
		transform: scale(0.98);
		background-color: var(--brass);
		opacity: 0.85;
	}

	.key[aria-disabled='true'] {
		color: var(--muted);
		background: transparent;
		box-shadow: inset 0 0 0 2px var(--line);
		opacity: 0.6;
		cursor: not-allowed;
	}

	.key:active[aria-disabled='true'] {
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.key.hit,
		.key:active {
			transform: none;
		}
	}
</style>
