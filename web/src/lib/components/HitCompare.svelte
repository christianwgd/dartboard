<script lang="ts">
	import { compareHits, fmtShare, type FieldHits } from '#lib/hitmap.ts';
	import HitBoard from './HitBoard.svelte';

	interface Side {
		name: string;
		hits: readonly FieldHits[];
	}

	let { a, b }: { a: Side; b: Side } = $props();

	let both = $derived(compareHits(a.hits, b.hits));
	let sides = $derived([
		{ name: a.name, map: both.a },
		{ name: b.name, map: both.b }
	]);
	let widest = $derived(Math.max(1, ...both.top.map((p) => Math.max(p.a, p.b))));
	// One choice for both boards, so a field can be compared by pointing at either.
	let picked = $derived(both.top[0]?.label ?? '20');
</script>

<div class="boards">
	{#each sides as side, i (i)}
		{@const shown = side.map.spots.find((s) => s.label === picked)}
		<figure>
			<h3 class:second={i === 1}><span class="key" aria-hidden="true"></span>{side.name}</h3>
			<HitBoard
				spots={side.map.spots}
				label="Hit map of {side.name}: most darts in {side.map.spots
					.slice(0, 5)
					.map((s) => s.label)
					.join(', ')}"
				bind:picked
			/>
			<figcaption>
				<b class="num">{picked}</b>
				<span class="num">{shown ? fmtShare(shown.share) : 'never hit'}</span>
			</figcaption>
		</figure>
	{/each}
</div>

<div class="details">
	<table>
		<caption>Most hit</caption>
		<thead>
			<tr>
				<td></td>
				<th scope="col">{a.name}</th>
				<th scope="col">{b.name}</th>
			</tr>
		</thead>
		<tbody>
			{#each both.top as pair (pair.label)}
				<tr>
					<th scope="row">{pair.label}</th>
					{#each [pair.a, pair.b] as share, i (i)}
						<td class:second={i === 1}>
							<span class="track" aria-hidden="true">
								<span class="bar" style:width="{(100 * share) / widest}%"></span>
							</span>
							<span class="num">{fmtShare(share)}</span>
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	<div>
		<table class="kinds">
			<thead>
				<tr>
					<td></td>
					<th scope="col">{a.name}</th>
					<th scope="col">{b.name}</th>
				</tr>
			</thead>
			<tbody>
				{#each both.kinds as kind (kind.label)}
					<tr>
						<th scope="row">{kind.label}</th>
						<td class="num" class:more={kind.a > kind.b}>{fmtShare(kind.a)}</td>
						<td class="num" class:more={kind.b > kind.a}>{fmtShare(kind.b)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p>
			{both.a.total} and {both.b.total} darts. The same colour means the same share of a player's darts.
		</p>
	</div>
</div>

<style>
	.boards {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-5);
	}

	figure {
		width: 100%;
		min-width: 0;
		max-width: 34rem;
		margin: 0 auto;
	}

	h3 {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
		overflow: hidden;
		font-size: 1.375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.key {
		flex: none;
		width: 14px;
		height: 14px;
		border-radius: 4px;
		background: var(--brass);
	}

	.second .key,
	.second .bar {
		background: var(--muted);
	}

	figcaption {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: var(--space-3);
		margin-top: var(--space-3);
		color: var(--muted);
		font-size: 1.25rem;
		white-space: nowrap;
	}

	figcaption b {
		color: var(--chalk);
		font-family: var(--font-display);
		font-size: 1.75rem;
	}

	.details {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		align-items: start;
		gap: var(--space-6);
		margin-top: var(--space-5);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	caption {
		margin-bottom: var(--space-3);
		font-family: var(--font-display);
		font-size: 1.25rem;
		font-weight: 700;
		text-align: left;
	}

	th,
	td {
		padding: 0;
		font-weight: 600;
		text-align: left;
	}

	thead td {
		width: 3.75rem;
	}

	.kinds thead td {
		width: auto;
	}

	tbody th {
		height: 44px;
		font-family: var(--font-display);
		font-size: 1.375rem;
		font-weight: 700;
	}

	tbody td {
		font-size: 1.25rem;
	}

	.track {
		display: inline-block;
		width: calc(100% - 4.25rem);
		height: 12px;
		margin-right: var(--space-2);
	}

	.bar {
		display: block;
		height: 100%;
		border-radius: var(--radius-panel);
		background: var(--brass);
	}

	.kinds th,
	.kinds td {
		border-bottom: 1px solid var(--line);
	}

	.kinds thead th {
		text-align: right;
	}

	thead th {
		padding-bottom: var(--space-2);
		overflow: hidden;
		color: var(--muted);
		font-size: 1rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.kinds tbody th {
		width: auto;
		font-family: inherit;
		font-size: 1.125rem;
		font-weight: 500;
	}

	.kinds tbody td {
		color: var(--muted);
		text-align: right;
	}

	.kinds .more {
		color: var(--chalk);
	}

	p {
		margin-top: var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	@media (max-width: 720px) {
		.boards {
			gap: var(--space-3);
		}

		.details {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-5);
		}

		h3 {
			font-size: 1.125rem;
		}
	}
</style>
