<script lang="ts">
	// Hands out the awards of a match one by one: a dart lands, the medal lights up level by level.
	import { ceremony, levelText, onlyOne, type Award } from '#lib/achievements.ts';
	import Medal from './Medal.svelte';

	let {
		awards,
		most = 5,
		hold = 4200,
		hands = true,
		onclose
	}: {
		/** The rarest first. */
		awards: Award[];
		most?: number;
		/** How long each one stays. */
		hold?: number;
		/** False on a screen nobody touches. */
		hands?: boolean;
		onclose: () => void;
	} = $props();

	const SPARKS = Array.from({ length: 18 }, (_, i) => {
		const angle = (i / 18) * 2 * Math.PI + (i % 3) * 0.12;
		const reach = 0.72 + ((i * 7) % 5) * 0.11;
		return {
			x: `${(Math.cos(angle) * reach).toFixed(3)}`,
			y: `${(Math.sin(angle) * reach).toFixed(3)}`,
			turn: `${(i * 97) % 360}deg`
		};
	});

	let list = $derived(ceremony(awards, most));
	let index = $state(0);
	let award = $derived(list[index]);
	let more = $derived(awards.length - list.length);

	function next() {
		if (index + 1 < list.length) index++;
		else onclose();
	}

	$effect(() => {
		const at = index;
		const timer = setTimeout(() => at === index && next(), hold);
		return () => clearTimeout(timer);
	});

	/** Keys and screen readers continue from here, and go back afterwards. */
	function takeFocus(node: HTMLElement) {
		if (!hands) return;
		const before = document.activeElement as HTMLElement | null;
		node.focus({ preventScroll: true });
		return () => before?.focus?.({ preventScroll: true });
	}
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onclose()} />

<div
	class="ceremony"
	role={hands ? 'dialog' : 'status'}
	aria-modal={hands ? 'true' : undefined}
	aria-label="New achievements"
	tabindex="-1"
	{@attach takeFocus}
>
	{#key index}
		<div class="stage {levelText(award) === 'Highest level' ? 'top' : ''}">
			<div class="target">
				<div class="halo"></div>
				<div class="shock"></div>
				{#each SPARKS as spark, i (i)}
					<i class="spark" style:--x={spark.x} style:--y={spark.y} style:--turn={spark.turn}></i>
				{/each}
				<div class="medal">
					<Medal
						glyph={award.glyph}
						group={award.group}
						level={award.level}
						levels={award.levels}
						size="100%"
					/>
				</div>
				<svg class="dart" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
					<path class="tip" d="M2 2 26 22 22 26Z" />
					<path class="barrel" d="m22 26 4-4 26 24-6 6Z" />
					<path class="shaft" d="m47 51 4-4 20 20-4 4Z" />
					<path class="flight" d="m64 60 6-2 26 14-12 2-2 10-10 12-14-26 2-6Z" />
				</svg>
			</div>
			<div class="words" aria-live="polite">
				<p class="who">{award.displayName}</p>
				<h2>{award.name}</h2>
				<p class="text">{award.text}</p>
				<p class="level">
					{[levelText(award), onlyOne(award) ? 'Nobody else has this one' : '']
						.filter(Boolean)
						.join(' · ')}
				</p>
			</div>
		</div>
	{/key}

	<div class="foot">
		{#if list.length > 1}
			<p class="dots" aria-label="{index + 1} of {list.length}">
				{#each list as a, i (`${a.playerId}-${a.key}`)}<span class:on={i <= index}></span>{/each}
			</p>
		{/if}
		{#if hands}
			<div class="buttons">
				<button class="btn go" type="button" onclick={next}>
					{index + 1 < list.length ? 'Next' : more > 0 ? `See ${more} more` : 'Nice'}
				</button>
				{#if index + 1 < list.length}
					<button class="btn quiet" type="button" onclick={onclose}>Skip</button>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.ceremony {
		--m: min(44vh, 62vw, 30rem);
		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 40;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		padding: var(--space-4) var(--space-4) calc(var(--space-4) + env(safe-area-inset-bottom, 0px));
		background: var(--slate);
		color: var(--chalk);
		text-align: center;
		outline: none;
		animation: open 260ms ease-out;
	}

	@keyframes open {
		from {
			opacity: 0;
		}
	}

	.stage {
		flex: 1 1 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(var(--m) * 0.14);
	}

	.target {
		position: relative;
		flex: none;
		width: var(--m);
		height: var(--m);
	}

	.target > * {
		position: absolute;
	}

	/* The medal hangs there dull until the dart lands at 520 ms. */
	.medal {
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		animation:
			hang 420ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards,
			struck 620ms cubic-bezier(0.2, 0.8, 0.3, 1) 520ms;
	}

	@keyframes hang {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}

	@keyframes struck {
		0% {
			transform: none;
		}
		14% {
			transform: scale(0.93) rotate(-4deg);
		}
		45% {
			transform: scale(1.05) rotate(2.5deg);
		}
		72% {
			transform: scale(0.99) rotate(-1deg);
		}
		100% {
			transform: none;
		}
	}

	.medal :global(.seg.lit) {
		animation: light 340ms ease-out calc(620ms + var(--i) * 170ms) backwards;
	}

	@keyframes light {
		from {
			fill: var(--line);
		}
		40% {
			fill: var(--chalk);
		}
	}

	.medal :global(.face),
	.medal :global(text) {
		animation: wake 260ms ease-out 540ms backwards;
	}

	@keyframes wake {
		from {
			opacity: 0.25;
		}
	}

	/* Its tip is the top left corner, which ends up just below the middle. */
	.dart {
		top: 62%;
		left: 60%;
		width: 52%;
		height: 52%;
		overflow: visible;
		transform-origin: 0 0;
		animation:
			fly 300ms cubic-bezier(0.5, 0, 0.9, 0.6) 230ms backwards,
			quiver 380ms ease-out 530ms,
			leave 300ms ease-in 1500ms forwards;
	}

	@keyframes fly {
		from {
			opacity: 0;
			transform: translate(190%, 190%) scale(2.4);
		}
		40% {
			opacity: 1;
		}
	}

	@keyframes quiver {
		20% {
			transform: rotate(5deg);
		}
		45% {
			transform: rotate(-3.5deg);
		}
		70% {
			transform: rotate(1.5deg);
		}
	}

	@keyframes leave {
		to {
			opacity: 0;
			transform: translate(22%, 22%);
		}
	}

	.tip {
		fill: var(--board-wire);
	}

	.barrel {
		fill: var(--setup);
	}

	.shaft {
		fill: var(--muted);
	}

	.flight {
		fill: var(--flight);
	}

	.shock,
	.halo {
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		border-radius: 50%;
	}

	.shock {
		border: calc(var(--m) * 0.02) solid var(--setup);
		animation: spread 760ms cubic-bezier(0.1, 0.7, 0.3, 1) 540ms both;
	}

	@keyframes spread {
		from {
			opacity: 0.9;
			transform: scale(0.8);
		}
		to {
			opacity: 0;
			transform: scale(1.75);
		}
	}

	.halo {
		background: var(--slate-2);
		transform: scale(1.28);
		animation: swell 700ms cubic-bezier(0.2, 0.8, 0.2, 1) 540ms backwards;
	}

	.top .halo {
		background: none;
		border: calc(var(--m) * 0.012) solid var(--setup);
		transform: scale(1.18);
	}

	@keyframes swell {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}

	/* Splinters in the colours of the board. */
	.spark {
		top: calc(50% - var(--m) * 0.0125);
		left: calc(50% - var(--m) * 0.03);
		width: calc(var(--m) * 0.06);
		height: calc(var(--m) * 0.025);
		border-radius: 1px;
		background: var(--board-red);
		opacity: 0;
		animation: burst 1100ms cubic-bezier(0.1, 0.75, 0.3, 1) 540ms;
	}

	.spark:nth-of-type(3n) {
		background: var(--board-green);
	}

	.spark:nth-of-type(3n + 1) {
		background: var(--setup);
	}

	@keyframes burst {
		from {
			opacity: 1;
			transform: rotate(var(--turn)) scale(0.6);
		}
		60% {
			opacity: 1;
		}
		to {
			opacity: 0;
			transform: translate(calc(var(--x) * var(--m)), calc(var(--y) * var(--m)))
				rotate(calc(var(--turn) + 300deg));
		}
	}

	.words {
		max-width: min(40rem, 100%);
	}

	.words > * {
		animation: rise 420ms cubic-bezier(0.2, 0.7, 0.2, 1) 700ms backwards;
	}

	.words > :nth-child(2) {
		animation-delay: 780ms;
	}

	.words > :nth-child(3) {
		animation-delay: 860ms;
	}

	.words > :nth-child(4) {
		animation-delay: 940ms;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(0.7em);
		}
	}

	.who {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--brass);
		font-size: clamp(1.125rem, calc(var(--m) * 0.09), 2.25rem);
		font-weight: 700;
	}

	h2 {
		font-size: clamp(1.75rem, calc(var(--m) * 0.19), 4.5rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.1;
	}

	.text {
		margin-top: calc(var(--m) * 0.03);
		font-size: clamp(1.0625rem, calc(var(--m) * 0.075), 1.875rem);
		line-height: 1.3;
	}

	.level {
		min-height: 1.5em;
		margin-top: calc(var(--m) * 0.02);
		color: var(--muted);
		font-size: clamp(1rem, calc(var(--m) * 0.06), 1.5rem);
	}

	.foot {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-4);
	}

	.dots {
		display: flex;
		gap: var(--space-2);
	}

	.dots span {
		width: 22px;
		height: 5px;
		border-radius: 1px;
		background: var(--line);
	}

	.dots .on {
		background: var(--setup);
	}

	.buttons {
		display: flex;
		gap: var(--space-3);
		width: min(24rem, 100%);
	}

	.buttons .btn {
		flex: 1 1 0;
	}

	.quiet {
		border-color: transparent;
		color: var(--muted);
	}

	/* Wide screens, from a phone on its side to a television: the words go next to the medal. */
	@media (min-aspect-ratio: 5/4) {
		.ceremony {
			--m: min(56vh, 36vw);
		}

		.stage {
			flex-direction: row;
			gap: calc(var(--m) * 0.36);
			text-align: left;
		}

		.words {
			flex: 0 1 auto;
			min-width: 0;
			max-width: 48vw;
		}

		.who {
			font-size: clamp(1.125rem, calc(var(--m) * 0.1), 4rem);
		}

		h2 {
			font-size: clamp(1.75rem, calc(var(--m) * 0.2), 8rem);
		}

		.text {
			font-size: clamp(1.0625rem, calc(var(--m) * 0.075), 3rem);
		}

		.level {
			font-size: clamp(1rem, calc(var(--m) * 0.06), 2.25rem);
		}
	}

	@media (min-aspect-ratio: 5/4) and (max-height: 560px) {
		.foot {
			flex-direction: row;
			justify-content: center;
		}
	}
</style>
