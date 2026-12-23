<script lang="ts">
	// The awards of a match, a small medal each. Tapping one leads to the player's collection.
	import { levelText, type Award } from '#lib/achievements.ts';
	import { href } from '#lib/base.ts';
	import Medal from './Medal.svelte';

	let { awards, names = true }: { awards: Award[]; names?: boolean } = $props();
</script>

<ul>
	{#each awards as award (`${award.matchId}-${award.playerId}-${award.key}`)}
		<li>
			<a href={href(`/achievements?player=${award.playerId}&show=${award.key}`)}>
				<Medal
					glyph={award.glyph}
					group={award.group}
					level={award.level}
					levels={award.levels}
					size="56px"
				/>
				<span class="words">
					<b>{award.name}</b>
					<span>{names ? award.displayName : levelText(award) || 'Reached'}</span>
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
		gap: var(--space-2) var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		min-width: 0;
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 72px;
		color: inherit;
		text-decoration: none;
	}

	a:active {
		background: var(--slate-2);
	}

	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}

	.words > * {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	b {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.words span {
		color: var(--muted);
		font-size: 1rem;
	}
</style>
