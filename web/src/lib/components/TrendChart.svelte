<script lang="ts">
	import { onMount } from 'svelte';
	import uPlot from 'uplot';
	import 'uplot/dist/uPlot.min.css';
	import { plainDate } from '#lib/matchview.ts';
	import { axisDates, type ChartData } from '#lib/statsview.ts';

	let {
		data,
		label,
		format
	}: { data: ChartData; label: string; format: (value: number) => string } = $props();

	let box = $state<HTMLDivElement>();
	let width = $state(0);
	let theme = $state(0);
	let tip = $state<{ x: number; y: number; value: string; date: string; smooth: string } | null>(
		null
	);
	let chart: uPlot | undefined;

	const summary = $derived(
		data.ys.length
			? `${label} over ${data.ys.length} points. Latest ${format(data.ys[data.ys.length - 1])}, best ${format(Math.max(...data.ys))}.`
			: label
	);

	onMount(() => {
		// Colours come from the tokens, so a theme switch needs a fresh chart.
		const observer = new MutationObserver(() => theme++);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});
		const resize = new ResizeObserver(([entry]) => {
			width = Math.floor(entry.contentRect.width);
		});
		if (box) resize.observe(box);
		return () => {
			observer.disconnect();
			resize.disconnect();
			chart?.destroy();
		};
	});

	function tokens() {
		const css = getComputedStyle(document.documentElement);
		const get = (name: string) => css.getPropertyValue(name).trim();
		return {
			slate: get('--slate'),
			chalk: get('--chalk'),
			brass: get('--brass'),
			line: get('--line'),
			muted: get('--muted'),
			font: get('--font-ui')
		};
	}

	$effect(() => {
		void theme;
		const host = box;
		if (!host || width < 120) return;
		const c = tokens();
		const height = width < 520 ? 220 : 280;
		const font = `15px ${c.font}`;
		const axis = {
			stroke: c.muted,
			font,
			grid: { stroke: c.line, width: 1 },
			ticks: { stroke: c.line, width: 1 },
			size: 52
		};
		chart?.destroy();
		chart = new uPlot(
			{
				width,
				height,
				legend: { show: false },
				padding: [12, 12, 0, 0],
				cursor: { drag: { x: false, y: false, setScale: false }, points: { size: 12 } },
				scales: { x: { time: true } },
				axes: [
					{
						...axis,
						space: 70,
						grid: { show: false },
						values: (_u, ticks, _axis, _space, step) => axisDates(ticks, step)
					},
					{ ...axis }
				],
				series: [
					{},
					{
						label,
						paths: () => null,
						points: { show: true, size: 7, width: 0, fill: c.muted, stroke: c.muted }
					},
					{ label: 'Trend', stroke: c.brass, width: 3, points: { show: false } }
				],
				hooks: {
					setCursor: [
						(u) => {
							const i = u.cursor.idx;
							if (i === null || i === undefined || u.cursor.left! < 0) {
								tip = null;
								return;
							}
							tip = {
								x: u.valToPos(data.xs[i], 'x'),
								y: u.valToPos(data.ys[i], 'y'),
								value: format(data.ys[i]),
								date: plainDate(new Date(data.xs[i] * 1000).toISOString()),
								smooth: format(data.smooth[i])
							};
						}
					]
				}
			},
			[data.xs, data.ys, data.smooth],
			host
		);
	});
</script>

<div class="chart" role="img" aria-label={summary} bind:this={box}>
	{#if tip}
		<div
			class="tip"
			style:left="{Math.min(Math.max(tip.x, 70), Math.max(width - 70, 70))}px"
			style:top="{tip.y}px"
		>
			<span class="num v">{tip.value}</span>
			<span class="d">{tip.date}</span>
			<span class="d">Trend <span class="num">{tip.smooth}</span></span>
		</div>
	{/if}
</div>

<style>
	.chart {
		position: relative;
		width: 100%;
		min-height: 220px;
	}

	.chart :global(.u-over) {
		touch-action: pan-y;
	}

	.tip {
		position: absolute;
		z-index: 2;
		transform: translate(-50%, calc(-100% - 16px));
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: var(--space-2) var(--space-3);
		border: 2px solid var(--brass);
		border-radius: var(--radius-key);
		background: var(--slate);
		pointer-events: none;
		white-space: nowrap;
	}

	.v {
		font-size: 1.375rem;
		font-weight: 700;
		line-height: 1.1;
	}

	.d {
		color: var(--muted);
		font-size: 0.9375rem;
	}
</style>
