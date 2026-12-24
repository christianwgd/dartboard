<script module lang="ts">
	import type { Dart } from '#lib/engine/x01.ts';

	export interface Hit {
		/** Stays the same while the dart is on the board. */
		key: string;
		dart: Dart;
	}

	/** Darts that arrive together still land one after the other. */
	const APART_MS = 260;
</script>

<script lang="ts">
	import { fade } from 'svelte/transition';
	import { dartLabel } from '#lib/engine/checkout.ts';
	import { at, field, ORDER, R, ring, spot, whole } from '#lib/board.ts';

	let {
		hits,
		aim = null,
		mood = null
	}: {
		hits: readonly Hit[];
		/** The number to throw at: all of it, or only its double or treble. */
		aim?: { segment: number; doubles: boolean; trebles?: boolean } | null;
		mood?: 'bust' | 'max' | 'leg' | null;
	} = $props();

	// When each dart lands, remembered so a later dart does not restart the ones before it.
	let waits: Record<string, number> = {};
	let darts = $derived.by(() => {
		const next: Record<string, number> = {};
		const perField: Record<string, number> = {};
		let fresh = 0;
		const list = hits.map(({ key, dart }) => {
			const wait = waits[key] ?? fresh++ * APART_MS;
			next[key] = wait;
			const name = dartLabel(dart);
			const nth = perField[name] ?? 0;
			perField[name] = nth + 1;
			return { key, wait, dart, path: field(dart), ...spot(dart, nth) };
		});
		waits = next;
		return list;
	});
	let label = $derived(
		hits.length > 0
			? `Dartboard: ${hits.map(({ dart }) => dartLabel(dart)).join(', ')}`
			: 'Dartboard'
	);
</script>

<svg
	class="board {mood}"
	class:hit={hits.length > 0}
	viewBox="-210 -210 420 420"
	role="img"
	aria-label={label}
>
	<circle class="surround" r={R.edge} />
	<g class="fields">
		{#each ORDER as n, i (n)}
			{@const odd = i % 2 === 1}
			<path class={odd ? 'light' : 'dark'} d={ring(R.outer, R.doubleIn, i * 18)} />
			<path class={odd ? 'green' : 'red'} d={ring(R.trebleIn, R.trebleOut, i * 18)} />
			<path class={odd ? 'green' : 'red'} d={ring(R.doubleIn, R.doubleOut, i * 18)} />
		{/each}
		<circle class="green" r={R.outer} />
		<circle class="red" r={R.bull} />
	</g>
	<g class="numbers" aria-hidden="true">
		{#each ORDER as n, i (n)}
			{@const p = at(R.numbers, i * 18)}
			<text
				class:lit={darts.some(({ dart }) => dart.segment === n) || aim?.segment === n}
				x={p.x}
				y={p.y}
				dy="0.36em"
			>
				{n}
			</text>
		{/each}
	</g>
	{#if aim}<path
			class="aim"
			d={aim.trebles
				? field({ segment: aim.segment, multiplier: 3 })
				: whole(aim.segment, aim.doubles)}
		/>{/if}
	{#if mood === 'max' || mood === 'leg'}
		<g class="wave">
			{#each ORDER as n, i (n)}
				<path d={ring(R.outer, R.doubleOut, i * 18)} style:animation-delay="{i * 45}ms" />
			{/each}
		</g>
	{/if}
	{#each darts as { key, wait, path } (key)}
		{#if path}
			<path
				class="glow"
				d={path}
				fill-rule="evenodd"
				style:--wait="{wait}ms"
				out:fade={{ duration: 260 }}
			/>
		{/if}
	{/each}
	{#each darts as { key, wait, x, y, path } (key)}
		<g transform="translate({x} {y})" style:--wait="{wait}ms" out:fade={{ duration: 260 }}>
			{#if path}
				<circle class="ripple" r="34" />
				<circle class="ripple late" r="34" />
			{/if}
			<g class="dart" class:missed={!path}>
				<circle class="shadow" r="7.5" cx="1.5" cy="2.5" />
				<path class="edge" d="M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5" />
				<path class="flight" d="M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5" />
			</g>
		</g>
	{/each}
</svg>

<style>
	.board {
		display: block;
		width: 100%;
		height: 100%;
	}

	.surround {
		fill: var(--board-surround);
	}

	.fields path,
	.fields circle {
		stroke: var(--board-wire);
		stroke-width: 1.2;
	}

	/* With darts in it, the board steps back so the fields they hit stand out. */
	.fields {
		transition: opacity 320ms ease-out;
	}

	.hit .fields {
		opacity: 0.5;
	}

	.dark {
		fill: var(--board-dark);
	}

	.light {
		fill: var(--board-light);
	}

	.red {
		fill: var(--board-red);
	}

	.green {
		fill: var(--board-green);
	}

	.numbers text {
		fill: var(--board-number);
		font-family: var(--font-display);
		font-size: 21px;
		font-weight: 700;
		text-anchor: middle;
		transition: fill 200ms ease-out;
	}

	.numbers .lit {
		fill: var(--board-lit);
	}

	/* Lit but clearly calmer than a field that was hit. */
	.aim {
		fill: var(--board-lit);
		fill-opacity: 0.32;
		stroke: var(--board-lit);
		stroke-width: 3;
		stroke-linejoin: round;
	}

	.glow {
		fill: var(--board-lit);
		stroke: var(--board-lit);
		stroke-width: 2;
		stroke-linejoin: round;
		animation: flash 620ms ease-out both;
		animation-delay: calc(var(--wait) + 130ms);
	}

	.bust .glow {
		fill: var(--board-number);
		stroke: var(--board-number);
		opacity: 0.6;
	}

	.ripple {
		fill: none;
		stroke: var(--board-lit);
		stroke-width: 3;
		opacity: 0;
		animation: ripple 720ms cubic-bezier(0.2, 0.7, 0.3, 1);
		animation-delay: calc(var(--wait) + 130ms);
	}

	.ripple.late {
		animation-delay: calc(var(--wait) + 250ms);
	}

	.dart {
		animation: land 170ms cubic-bezier(0.5, 0, 0.9, 0.6) both;
		animation-delay: var(--wait);
	}

	.dart.missed {
		opacity: 0.65;
	}

	.shadow {
		fill: #000;
		opacity: 0.35;
	}

	/* A dart from the front: its four flights, light with a dark edge to show on every colour. */
	.edge,
	.flight {
		fill: none;
		stroke: #17201b;
		stroke-width: 6.4;
		stroke-linecap: round;
	}

	.flight {
		stroke: #fff;
		stroke-width: 3;
	}

	.wave path {
		fill: var(--board-lit);
		opacity: 0;
		animation: wave 700ms ease-out 2;
	}

	@keyframes land {
		from {
			opacity: 0;
			transform: scale(3.4);
		}
		to {
			transform: none;
		}
	}

	@keyframes flash {
		0% {
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		34% {
			opacity: 0.35;
		}
		56% {
			opacity: 1;
		}
	}

	@keyframes ripple {
		from {
			opacity: 0.9;
			transform: scale(0.15);
		}
		to {
			opacity: 0;
			transform: scale(1.25);
		}
	}

	@keyframes wave {
		from {
			opacity: 0.85;
		}
		to {
			opacity: 0;
		}
	}
</style>
