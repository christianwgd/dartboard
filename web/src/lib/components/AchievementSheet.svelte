<script lang="ts">
	// One achievement in full: its levels with the day each was reached, and who else has it.
	import { progress, type Achievement } from '#lib/achievements.ts';
	import type { PlayerBasic } from '#lib/api/people.ts';
	import { href } from '#lib/base.ts';
	import { plainDate } from '#lib/matchview.ts';
	import Avatar from './Avatar.svelte';
	import Medal from './Medal.svelte';

	let {
		achievement: a,
		players,
		playerId,
		onclose
	}: {
		achievement: Achievement;
		players: PlayerBasic[];
		playerId: number;
		onclose: () => void;
	} = $props();

	let p = $derived(progress(a));
	let holders = $derived(
		a.holders.flatMap((h) => {
			const player = players.find((x) => x.id === h.playerId);
			return player ? [{ player, level: h.level }] : [];
		})
	);

	/** Focus goes into the sheet, stays there, and returns to where it was. */
	function modal(node: HTMLElement) {
		const before = document.activeElement as HTMLElement | null;
		const { overflow } = document.body.style;
		document.body.style.overflow = 'hidden';
		node.focus({ preventScroll: true });
		return () => {
			document.body.style.overflow = overflow;
			before?.focus?.({ preventScroll: true });
		};
	}

	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') return onclose();
		if (event.key !== 'Tab') return;
		const sheet = event.currentTarget as HTMLElement;
		const stops = sheet.querySelectorAll<HTMLElement>('a[href], button');
		const first = stops[0];
		const last = stops[stops.length - 1];
		const at = document.activeElement;
		if (event.shiftKey && (at === first || at === sheet)) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && at === last) {
			event.preventDefault();
			first.focus();
		}
	}
</script>

<div class="back" onclick={onclose} role="presentation"></div>
<div
	class="sheet"
	role="dialog"
	aria-modal="true"
	aria-labelledby="sheet-h"
	tabindex="-1"
	onkeydown={keys}
	{@attach modal}
>
	<div class="top">
		<Medal
			glyph={a.glyph}
			group={a.group}
			level={a.level}
			levels={a.goals.length}
			share={p.share}
			size="min(132px, 32vw)"
		/>
		<div class="title">
			<h2 id="sheet-h">{a.name}</h2>
			{#if p.text}<p class="now num">{p.text}</p>{/if}
			{#if a.matchId}<a href={href(`/match/${a.matchId}`)}>Open the match that did it</a>{/if}
		</div>
	</div>

	<ol>
		{#each a.texts as text, i (i)}
			<li class:reached={i < a.level}>
				<span class="mark" aria-hidden="true"></span>
				<span class="text">{text}</span>
				<span class="when">{a.earned[i] ? plainDate(a.earned[i]) : ''}</span>
			</li>
		{/each}
	</ol>

	<h3>{holders.length === 0 ? 'Nobody has this one yet' : 'Who has it'}</h3>
	{#if holders.length > 0}
		<ul>
			{#each holders as { player, level } (player.id)}
				<li>
					<Avatar name={player.displayName} url={player.avatarUrl} size={40} />
					<span class="name" class:mine={player.id === playerId}>{player.displayName}</span>
					{#if a.goals.length > 1}<span class="lv">Level {level}</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
	<button class="btn" type="button" onclick={onclose}>Close</button>
</div>

<style>
	.back {
		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 30;
		background: rgba(10, 14, 12, 0.62);
		animation: fade 180ms ease-out;
	}

	.sheet {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 31;
		max-width: 36rem;
		max-height: 88%;
		margin: 0 auto;
		padding: var(--space-5) var(--space-5) calc(var(--space-5) + env(safe-area-inset-bottom, 0px));
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		border-top: 4px solid var(--setup);
		background: var(--slate);
		outline: none;
		animation: up 260ms cubic-bezier(0.2, 0.7, 0.2, 1);
	}

	@media (min-width: 700px) and (min-height: 600px) {
		.sheet {
			top: 50%;
			bottom: auto;
			transform: translateY(-50%);
			animation-name: fade;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	@keyframes up {
		from {
			transform: translateY(40%);
			opacity: 0;
		}
	}

	.top {
		display: flex;
		align-items: center;
		gap: var(--space-5);
	}

	.title {
		min-width: 0;
	}

	h2 {
		font-size: 2rem;
		letter-spacing: -0.02em;
		line-height: 1.1;
	}

	.now {
		margin: var(--space-2) 0;
		font-size: 1.25rem;
		font-weight: 600;
	}

	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ol {
		margin: var(--space-5) 0;
		border-top: 1px solid var(--line);
	}

	ol li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 52px;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--line);
		color: var(--muted);
		font-size: 1.0625rem;
		line-height: 1.3;
	}

	.mark {
		flex: none;
		width: 16px;
		height: 16px;
		border: 2px solid var(--line);
		border-radius: 50%;
	}

	.reached {
		color: var(--chalk);
	}

	.reached .mark {
		border-color: var(--setup);
		background: var(--setup);
	}

	.text {
		flex: 1 1 0;
		min-width: 0;
	}

	.when {
		flex: none;
		color: var(--muted);
		font-size: 1rem;
	}

	h3 {
		margin-bottom: var(--space-3);
		font-size: 1.25rem;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(13rem, 100%), 1fr));
		gap: var(--space-2) var(--space-4);
	}

	ul li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: 48px;
	}

	.name {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 500;
	}

	.mine {
		color: var(--brass);
		font-weight: 700;
	}

	.lv {
		flex: none;
		color: var(--muted);
	}

	.btn {
		width: 100%;
		margin-top: var(--space-5);
	}
</style>
