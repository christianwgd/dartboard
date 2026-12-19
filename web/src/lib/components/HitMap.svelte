<script lang="ts">
	import { at, field, ORDER, R } from '#lib/board.ts';
	import { fmtShare, hitMap, type FieldHits } from '#lib/hitmap.ts';
	import { dartLabel } from '#lib/engine/checkout.ts';
	import type { Dart } from '#lib/engine/x01.ts';

	let { hits, name }: { hits: readonly FieldHits[]; name: string } = $props();

	const TOP = 5;
	const FIELDS: Dart[] = [
		...ORDER.flatMap((segment) => [1, 2, 3].map((multiplier) => ({ segment, multiplier }))),
		{ segment: 25, multiplier: 1 },
		{ segment: 25, multiplier: 2 }
	];

	let map = $derived(hitMap(hits));
	let spots = $derived(new Map(map.spots.map((s) => [s.label, s])));
	let top = $derived(map.spots.slice(0, TOP));
	// Falls back to the favourite field whenever other numbers come in.
	let picked = $derived(map.spots[0]?.label ?? '20');
	let shown = $derived(spots.get(picked));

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

<div class="map">
	<figure>
		<svg
			viewBox="-210 -210 420 420"
			role="img"
			aria-label="Hit map of {name}: most darts in {top.map((s) => s.label).join(', ')}"
			{@attach pick}
		>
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
					style:fill-opacity={spots.get(label)?.heat ?? 0}
				/>
				{#if label === picked}<path class="picked" {d} />{/if}
			{/each}
			{#each ORDER as n, i (n)}
				{@const p = at(R.numbers, i * 18)}
				<text x={p.x} y={p.y} dy="0.36em" aria-hidden="true">{n}</text>
			{/each}
		</svg>
		<figcaption aria-live="polite">
			<b class="num">{picked}</b>
			<span class="num">
				{#if shown}
					{shown.n}
					{shown.n === 1 ? 'dart' : 'darts'}, {fmtShare(shown.share)}
				{:else}
					never hit
				{/if}
			</span>
		</figcaption>
	</figure>

	<div class="side">
		<h3>Most hit</h3>
		<ol>
			{#each top as s (s.label)}
				<li>
					<span class="label">{s.label}</span>
					<span class="track" aria-hidden="true">
						<span class="bar" style:width="{(100 * s.n) / top[0].n}%"></span>
					</span>
					<span class="num share">{fmtShare(s.share)}</span>
				</li>
			{/each}
		</ol>
		<dl>
			{#each map.kinds as kind (kind.label)}
				<div>
					<dt>{kind.label}</dt>
					<dd class="num">{fmtShare(kind.share)}</dd>
				</div>
			{/each}
		</dl>
		<p>
			{map.total}
			{map.total === 1 ? 'dart' : 'darts'}. Turns entered as a total are not in here.
		</p>
	</div>
</div>

<style>
	.map {
		display: grid;
		grid-template-columns: minmax(0, 11fr) minmax(0, 9fr);
		align-items: center;
		gap: var(--space-6);
	}

	figure {
		width: 100%;
		max-width: 34rem;
		margin: 0 auto;
	}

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

	figcaption {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: var(--space-3);
		margin-top: var(--space-3);
		color: var(--muted);
		font-size: 1.25rem;
	}

	figcaption b {
		color: var(--chalk);
		font-family: var(--font-display);
		font-size: 1.75rem;
	}

	h3 {
		margin-bottom: var(--space-3);
		font-size: 1.25rem;
	}

	ol {
		margin: 0 0 var(--space-5);
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 3.25rem minmax(0, 1fr) 3rem;
		align-items: center;
		gap: var(--space-3);
		min-height: 44px;
	}

	.label {
		font-family: var(--font-display);
		font-size: 1.375rem;
		font-weight: 700;
	}

	.track {
		height: 12px;
	}

	.bar {
		display: block;
		height: 100%;
		border-radius: var(--radius-panel);
		background: var(--brass);
	}

	.share {
		font-size: 1.25rem;
		font-weight: 600;
		text-align: right;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
		gap: var(--space-3) var(--space-4);
		margin: 0;
	}

	dt {
		color: var(--muted);
		font-size: 1rem;
	}

	dd {
		margin: 0;
		font-size: 1.625rem;
		font-weight: 600;
	}

	p {
		margin-top: var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	@media (max-width: 720px) {
		.map {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-5);
		}
	}
</style>
