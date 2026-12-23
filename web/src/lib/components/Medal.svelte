<script lang="ts">
	// A medal drawn like a small dartboard. The ring has one segment per level and lights up as they are reached.
	import { segment, toneOf } from '#lib/achievements.ts';

	let {
		glyph,
		group,
		level,
		levels,
		share = 0,
		size = '88px'
	}: {
		glyph: string;
		group: string;
		level: number;
		levels: number;
		/** Progress to the next level, 0 to 1. */
		share?: number;
		/** Any CSS length. */
		size?: string;
	} = $props();

	const FONT = [0, 40, 34, 26, 20];
	let paths = $derived(Array.from({ length: levels }, (_, i) => segment(i, levels, 40, 48)));
	let full = $derived(level >= levels);
</script>

<svg
	class="medal {toneOf(group)}"
	class:locked={level === 0}
	class:full
	viewBox="0 0 100 100"
	style:width={size}
	style:height={size}
	aria-hidden="true"
	focusable="false"
>
	{#each paths as d, i (i)}
		<path {d} class="seg" class:lit={i < level} style:--i={i} />
	{/each}
	{#if level < levels && share > 0}
		<path class="share" d={segment(level, levels, 40, 48, Math.min(0.97, Math.max(0.05, share)))} />
	{/if}
	<circle class="face" cx="50" cy="50" r="36" />
	<circle class="wire" cx="50" cy="50" r="31.5" />
	<text x="50" y="50" dy="0.35em" font-size={FONT[Math.min(glyph.length, 4)]}>{glyph}</text>
</svg>

<style>
	.medal {
		--face: var(--board-dark);
		--ink: var(--board-light);
		flex: none;
		display: block;
		overflow: visible;
	}

	/* Black like the big singles; the edge keeps it apart from a dark page. */
	.dark .face {
		stroke: var(--board-light);
		stroke-width: 1.5;
	}

	.red {
		--face: var(--board-red);
		--ink: #fbf3e4;
	}

	.green {
		--face: var(--board-green);
		--ink: #fbf3e4;
	}

	.light {
		--face: var(--board-light);
		--ink: var(--board-dark);
	}

	.brass {
		--face: var(--setup);
		--ink: var(--on-setup);
	}

	.face {
		fill: var(--face);
	}

	.wire {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1;
		opacity: 0.35;
	}

	.seg {
		fill: var(--line);
	}

	.seg.lit {
		fill: var(--setup);
	}

	.share {
		fill: var(--setup);
		opacity: 0.45;
	}

	text {
		fill: var(--ink);
		font-family: var(--font-display);
		font-weight: 800;
		letter-spacing: -0.03em;
		text-anchor: middle;
	}

	/* Not reached yet: only the outline of what it will be. */
	.locked .face {
		fill: none;
		stroke: var(--line);
		stroke-width: 1.5;
	}

	.locked .wire {
		display: none;
	}

	.locked text {
		fill: var(--muted);
	}

	/* Every level reached: a second wire, as around the bull. */
	.full .wire {
		stroke-width: 2.2;
		opacity: 0.8;
	}
</style>
