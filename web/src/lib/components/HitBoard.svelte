<script lang="ts">
	import { at, field, ORDER, R } from '#lib/board.ts';
	import { dartLabel } from '#lib/engine/checkout.ts';
	import type { Dart } from '#lib/engine/x01.ts';
	import type { Spot } from '#lib/hitmap.ts';

	let {
		spots,
		label: description,
		picked = $bindable()
	}: { spots: readonly Spot[]; label: string; picked: string } = $props();

	const FIELDS: Dart[] = [
		...ORDER.flatMap((segment) => [1, 2, 3].map((multiplier) => ({ segment, multiplier }))),
		{ segment: 25, multiplier: 1 },
		{ segment: 25, multiplier: 2 }
	];

	let heat = $derived(new Map(spots.map((s) => [s.label, s.heat])));

	/** Pointing at a field, or touching it, shows its number. */
	function pick(svg: SVGSVGElement) {
		const choose = (event: PointerEvent) => {
			const label = (event.target as Element).getAttribute('data-field');
			if (label) picked = label;
		};
		svg.addEventListener('pointerdown', choose);
		svg.addEventListener('pointermove', choose);
		return () => {
			svg.removeEventListener('pointerdown', choose);
			svg.removeEventListener('pointermove', choose);
		};
	}
</script>

<svg viewBox="-210 -210 420 420" role="img" aria-label={description} {@attach pick}>
	<circle class="surround" r={R.edge} />
	{#each FIELDS as dart (dartLabel(dart))}
		{@const label = dartLabel(dart)}
		{@const d = field(dart)}
		<path class="cold" {d} fill-rule="evenodd" />
		<path
			class="heat"
			{d}
			fill-rule="evenodd"
			data-field={label}
			style:fill-opacity={heat.get(label) ?? 0}
		/>
		{#if label === picked}<path class="picked" {d} />{/if}
	{/each}
	{#each ORDER as n, i (n)}
		{@const p = at(R.numbers, i * 18)}
		<text x={p.x} y={p.y} dy="0.36em" aria-hidden="true">{n}</text>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
	}

	.surround {
		fill: var(--board-surround);
	}

	.cold {
		fill: var(--board-dark);
		stroke: #3b4741;
		stroke-width: 1;
	}

	.heat {
		fill: var(--board-lit);
	}

	.picked {
		fill: none;
		stroke: #fff;
		stroke-width: 2.5;
		stroke-linejoin: round;
		pointer-events: none;
	}

	text {
		fill: var(--board-number);
		font-family: var(--font-display);
		font-size: 21px;
		font-weight: 700;
		text-anchor: middle;
		pointer-events: none;
	}
</style>
