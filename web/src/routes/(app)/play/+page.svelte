<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { api } from '#lib/api/default.ts';
	import { createMatch } from '#lib/api/matches.ts';
	import { href } from '#lib/base.ts';
	import AddPlayerForm from '#lib/components/AddPlayerForm.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import Segmented from '#lib/components/Segmented.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import { marksFor, MAX_AVERAGE, MIN_AVERAGE } from '#lib/engine/computer.ts';
	import { session, type Player } from '#lib/session.svelte.ts';
	import {
		MAX_LEGS,
		MAX_PLAYERS,
		MAX_SETS,
		defaultSetup,
		dropIndex,
		initialOrder,
		move,
		nonMembers,
		problem,
		restore,
		save,
		shuffle,
		slot,
		toBody,
		toggle
	} from '#lib/setup.ts';

	let players = $state<Player[] | null>(null);
	let loadFailed = $state(false);
	let setup = $state(defaultSetup());
	let ready = $state(false);
	let starting = $state(false);
	let startError = $state<string | null>(null);
	let moreRules = $state(false);
	let adding = $state(false);
	let computers = $state<Player[]>([]);
	let computersOpen = $state(false);

	const meId = $derived(session.user?.player?.id);
	const leagues = $derived(session.leagues ?? []);
	const league = $derived(leagues.find((l) => l.id === setup.leagueId) ?? null);
	const byId = $derived(new Map([...(players ?? []), ...computers].map((p) => [p.id, p])));
	const lacking = $derived(problem(setup, league, [...byId.values()]));
	const showComputers = $derived(
		(computersOpen && !league) || computers.some((p) => setup.order.includes(p.id))
	);
	const outsiders = $derived(nonMembers(setup.order, league));

	async function load() {
		loadFailed = false;
		try {
			const [{ data }, bots] = await Promise.all([
				api.GET('/api/v1/players'),
				api.GET('/api/v1/computers')
			]);
			if (data) {
				players = data;
				computers = bots.data ?? [];
				const remembered = restore();
				remembered.order = initialOrder(
					remembered.order,
					[...data, ...computers].map((p) => p.id),
					meId
				);
				setup = remembered;
				ready = true;
			} else if (session.user) loadFailed = true;
		} catch {
			loadFailed = true;
		}
	}

	onMount(load);

	// A remembered league that no longer exists, or that the player cannot see, is dropped.
	$effect(() => {
		if (session.leagues && setup.leagueId !== null && !league) setup.leagueId = null;
	});

	// A new choice makes an old failure message stale.
	$effect(() => {
		void JSON.stringify(setup);
		startError = null;
	});

	// Remember every change for next time.
	$effect(() => {
		if (ready) save($state.snapshot(setup));
	});

	const summary = $derived.by(() => {
		if (setup.order.length === 0) return 'Pick at least one player.';
		const names = setup.order.map((id) => byId.get(id)?.displayName ?? 'Player').join(', ');
		const target = setup.playSets
			? `first to ${setup.setsToWin} ${setup.setsToWin === 1 ? 'set' : 'sets'}`
			: `first to ${setup.legsToWin} ${setup.legsToWin === 1 ? 'leg' : 'legs'}`;
		const out = { double: 'double out', straight: 'straight out', master: 'master out' }[
			setup.outRule
		];
		if (setup.game === 'atc') {
			return `${names}. Around the Clock, ${target}, ${setup.bull ? 'with' : 'without'} the bull.`;
		}
		if (setup.game === 'cricket') {
			const scoring = { standard: 'standard scoring', cutthroat: 'cutthroat', none: 'no scoring' };
			return `${names}. Cricket, ${target}, ${scoring[setup.scoring]}.`;
		}
		return `${names}. ${setup.start}, ${target}, ${out}.`;
	});

	const SCORING_HELP = {
		standard: 'Extra marks on a field you closed are points for you. Most points win.',
		cutthroat:
			'Extra marks are points for everyone who has not closed the field. Fewest points win.',
		none: 'No points. Whoever closes every field first wins.'
	};

	const ADVANCE_HELP = {
		one: 'Hit 1 to 20 in order. Any part of the number counts, and moves you on by one.',
		multiplier: 'Hit 1 to 20 in order. A double moves you on by two numbers, a treble by three.',
		doubles: 'Hit 1 to 20 in order, with doubles only.'
	};

	let computerList = $state<HTMLElement>();

	async function openComputers() {
		computersOpen = true;
		await tick();
		// They open below the players, often under the edge of the screen.
		computerList?.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
	}

	/** How well a computer plays the chosen game. */
	function strength(average: number): string {
		if (setup.game === 'x01') return `Averages ${average}`;
		if (setup.game === 'cricket') return `${marksFor(average)} marks a round`;
		return `Averages ${average} in 501`;
	}

	let ownAverage = $state<number | null>(null);
	let ownError = $state('');
	const ownFits = $derived(
		Number.isInteger(ownAverage) &&
			(ownAverage as number) >= MIN_AVERAGE &&
			(ownAverage as number) <= MAX_AVERAGE
	);

	/** Picks the computer with the typed average, which may be one of those listed already. */
	async function addComputer(event: SubmitEvent) {
		event.preventDefault();
		if (!ownFits) {
			ownError = `Enter a whole number from ${MIN_AVERAGE} to ${MAX_AVERAGE}.`;
			return;
		}
		ownError = '';
		try {
			const { data } = await api.POST('/api/v1/computers', { body: { average: ownAverage! } });
			if (!data) throw new Error();
			if (!computers.some((p) => p.id === data.id)) {
				computers = [...computers, data].sort(
					(a, b) => (a.computerAverage ?? 0) - (b.computerAverage ?? 0)
				);
			}
			if (!setup.order.includes(data.id)) setup.order = toggle(setup.order, data.id);
			ownAverage = null;
		} catch {
			ownError = 'The computer could not be added. Try again.';
		}
	}

	function pickGame(value: number | 'cricket' | 'atc') {
		if (typeof value === 'number') {
			setup.game = 'x01';
			setup.start = value;
		} else setup.game = value;
	}

	function position(id: number): number {
		return setup.order.indexOf(id) + 1;
	}

	function ordinal(n: number): string {
		return ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
	}

	// Throwing order: drag by the handle (pointer events) or use the keyboard.
	interface Hold {
		id: number;
		from: number;
		to: number;
		dy: number;
		mode: 'pointer' | 'key' | 'settle';
	}

	let hold = $state<Hold | null>(null);
	let announcement = $state('');
	let rowHeight = 0;
	let startY = 0;
	let pendingY = 0;
	let frame = 0;
	let settleTimer = 0;
	let listEl = $state<HTMLOListElement>();

	function nameOf(id: number): string {
		return byId.get(id)?.displayName ?? 'Player';
	}

	function reduced(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function announce(id: number, to: number) {
		announcement = `${nameOf(id)}, position ${to + 1} of ${setup.order.length}`;
	}

	function lift(id: number, mode: 'pointer' | 'key') {
		const from = setup.order.indexOf(id);
		const row = listEl?.children[from] as HTMLElement | undefined;
		if (from === -1 || !row) return false;
		rowHeight = row.offsetHeight;
		hold = { id, from, to: from, dy: 0, mode };
		announce(id, from);
		return true;
	}

	function shiftOf(i: number): number {
		if (!hold) return 0;
		if (i === hold.from) return hold.dy;
		return (slot(i, hold.from, hold.to) - i) * rowHeight;
	}

	function shownAt(i: number): number {
		return hold ? slot(i, hold.from, hold.to) + 1 : i + 1;
	}

	async function land(handle?: HTMLElement | null) {
		const held = hold;
		if (!held) return;
		setup.order = move(setup.order, held.from, held.to);
		hold = null;
		await tick();
		handle?.focus({ preventScroll: true });
	}

	function drop(handle: HTMLElement) {
		const held = hold;
		if (!held) return;
		if (held.from === held.to || reduced()) {
			void land(handle);
			return;
		}
		// Settle into the slot, then commit the new order.
		hold = { ...held, dy: (held.to - held.from) * rowHeight, mode: 'settle' };
		clearTimeout(settleTimer);
		settleTimer = window.setTimeout(() => void land(handle), 170);
	}

	function cancel(handle?: HTMLElement | null) {
		cancelAnimationFrame(frame);
		frame = 0;
		if (!hold) return;
		announcement = `${nameOf(hold.id)} stays in position ${hold.from + 1}`;
		hold = null;
		handle?.focus({ preventScroll: true });
	}

	function onGripDown(event: PointerEvent, id: number) {
		if (hold || (event.pointerType === 'mouse' && event.button !== 0)) return;
		if (!lift(id, 'pointer')) return;
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		startY = event.clientY;
		pendingY = event.clientY;
		event.preventDefault();
	}

	function onGripMove(event: PointerEvent) {
		if (hold?.mode !== 'pointer') return;
		pendingY = event.clientY;
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			if (hold?.mode !== 'pointer') return;
			const last = setup.order.length - 1;
			const dy = Math.min(last - hold.from, Math.max(-hold.from, (pendingY - startY) / rowHeight));
			const to = dropIndex(hold.from, dy * rowHeight, rowHeight, setup.order.length);
			if (to !== hold.to) announce(hold.id, to);
			hold = { ...hold, dy: dy * rowHeight, to };
		});
	}

	function onGripUp(event: PointerEvent) {
		if (hold?.mode !== 'pointer') return;
		cancelAnimationFrame(frame);
		frame = 0;
		drop(event.currentTarget as HTMLElement);
	}

	function onGripKey(event: KeyboardEvent, id: number) {
		const handle = event.currentTarget as HTMLElement;
		if (hold && hold.mode !== 'key') return;
		const confirm = event.key === 'Enter' || event.key === ' ';
		if (!hold) {
			if (!confirm) return;
			event.preventDefault();
			lift(id, 'key');
			return;
		}
		if (confirm) {
			event.preventDefault();
			drop(handle);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			cancel(handle);
		} else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			event.preventDefault();
			const to = Math.min(
				setup.order.length - 1,
				Math.max(0, hold.to + (event.key === 'ArrowUp' ? -1 : 1))
			);
			if (to === hold.to) return;
			hold = { ...hold, to, dy: (to - hold.from) * rowHeight };
			announce(hold.id, to);
		}
	}

	function onGripBlur() {
		// Losing focus while keyboard-reordering drops the pick-up without changing anything.
		if (hold?.mode === 'key') cancel();
	}

	function shuffleOrder() {
		setup.order = shuffle(setup.order);
		announcement = 'Throwing order shuffled';
	}

	// A player added here is picked straight away, last in the throwing order.
	function added(player: Player) {
		players = [...(players ?? []), player];
		setup.order = toggle(setup.order, player.id);
		adding = false;
	}

	async function start() {
		if (lacking || starting) return;
		starting = true;
		startError = null;
		const result = await createMatch(toBody($state.snapshot(setup)));
		if (!result.ok) {
			startError = result.message;
			starting = false;
			return;
		}
		try {
			await goto(href(`/match/${result.data.id}`));
		} finally {
			// Free the button if the navigation fails or is cancelled.
			starting = false;
		}
	}
</script>

<svelte:head>
	<title>Quick play - Dartboard</title>
</svelte:head>

{#snippet chip(player: Player, sub?: string)}
	{@const place = position(player.id)}
	{@const out = league !== null && !league.playerIds.includes(player.id)}
	<li>
		<button
			type="button"
			class="chip"
			class:on={place > 0}
			aria-pressed={place > 0}
			disabled={place === 0 && setup.order.length >= MAX_PLAYERS}
			onclick={() => (setup.order = toggle(setup.order, player.id))}
		>
			<Avatar name={player.displayName} url={player.avatarUrl} size={40} />
			<span class="label">
				<span class="name">{player.displayName}</span>
				{#if player.id === meId}<span class="sub">You</span>{/if}
				{#if sub}<span class="sub">{sub}</span>{/if}
				{#if out && place > 0}<span class="sub warn">Not in this league</span>{/if}
			</span>
			<span class="order num" aria-hidden={place === 0}>
				{#if place > 0}{place}{/if}
			</span>
			{#if place > 0}<span class="sr">, throws {ordinal(place)}</span>{/if}
		</button>
	</li>
{/snippet}

<div class="wrap">
	<h1>Set up a match</h1>

	{#if players && players.length === 0}
		<Notice title="No players yet">
			A match needs at least one player. Add players on the Players tab.
		</Notice>
	{:else if loadFailed}
		<Notice title="Could not load players">
			The list did not come through.
			{#snippet action()}
				<button class="btn" type="button" onclick={load}>Try again</button>
			{/snippet}
		</Notice>
	{:else if players}
		<div class="cols">
			<section class="who" aria-labelledby="who-h">
				<h2 id="who-h">Who is playing</h2>
				<p class="hint">Tap players in the order they throw. Up to {MAX_PLAYERS}.</p>

				<ul class="chips">
					{#each players as player (player.id)}
						{@render chip(player)}
					{/each}
				</ul>

				{#if adding}
					<div class="add">
						<AddPlayerForm
							canSignIn={session.user?.isStaff ?? false}
							onadded={added}
							oncancel={() => (adding = false)}
						/>
					</div>
				{:else}
					<div class="adds">
						<button type="button" class="btn" onclick={() => (adding = true)}>Add player</button>
						{#if computers.length > 0 && !showComputers && !league}
							<button type="button" class="btn" onclick={openComputers}> Play the computer </button>
						{/if}
					</div>
				{/if}

				{#if showComputers}
					<h3 class="computers">Computer</h3>
					<ul class="chips" bind:this={computerList}>
						{#each computers as player (player.id)}
							{@render chip(player, strength(player.computerAverage ?? 0))}
						{/each}
					</ul>
					<form class="own" onsubmit={addComputer} novalidate>
						<label for="own-average">Other average</label>
						<input
							id="own-average"
							class="num"
							type="number"
							inputmode="numeric"
							min={MIN_AVERAGE}
							max={MAX_AVERAGE}
							placeholder="52"
							aria-describedby={ownError ? 'own-error' : undefined}
							bind:value={ownAverage}
							oninput={() => (ownError = '')}
						/>
						<button class="btn" type="submit" disabled={setup.order.length >= MAX_PLAYERS}>
							Add
						</button>
						{#if ownError}<p id="own-error" class="own-error" role="alert">{ownError}</p>{/if}
					</form>
				{/if}

				{#if setup.order.length > 1}
					<div class="order-head">
						<h3>Throwing order</h3>
						<button type="button" class="btn small" onclick={shuffleOrder}> Shuffle order </button>
					</div>
					<ol class="order-list" bind:this={listEl}>
						{#each setup.order as id, i (id)}
							{@const active = hold?.id === id}
							<li
								class:held={active}
								class:settling={active && hold?.mode === 'settle'}
								class:moving={hold !== null && !active}
								style:transform={hold
									? active
										? `translateY(${shiftOf(i)}px) scale(1.02)`
										: `translateY(${shiftOf(i)}px)`
									: null}
							>
								<button
									type="button"
									class="grip"
									aria-label="Reorder {nameOf(id)}, position {i + 1} of {setup.order.length}"
									aria-pressed={active && hold?.mode === 'key'}
									aria-describedby="order-help"
									onpointerdown={(e) => onGripDown(e, id)}
									onpointermove={onGripMove}
									onpointerup={onGripUp}
									onpointercancel={() => cancel()}
									onkeydown={(e) => onGripKey(e, id)}
									onblur={onGripBlur}
								>
									<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
										<circle cx="9" cy="6" r="1.8" /><circle cx="15" cy="6" r="1.8" />
										<circle cx="9" cy="12" r="1.8" /><circle cx="15" cy="12" r="1.8" />
										<circle cx="9" cy="18" r="1.8" /><circle cx="15" cy="18" r="1.8" />
									</svg>
								</button>
								<span class="num n" aria-hidden="true">{shownAt(i)}</span>
								<span class="nm">{nameOf(id)}</span>
							</li>
						{/each}
					</ol>
					<p id="order-help" class="order-help">
						Drag the handle to reorder. With a keyboard, press Space to pick up, the arrow keys to
						move, Space to drop and Escape to cancel.
					</p>
					<p class="sr" aria-live="assertive" role="status">{announcement}</p>
				{/if}
			</section>

			<section class="rules" aria-label="Rules">
				<Segmented
					legend="Game"
					name="start"
					options={[
						{ value: 301, label: '301' },
						{ value: 501, label: '501' },
						{ value: 701, label: '701' },
						{ value: 'cricket', label: 'Cricket' },
						{ value: 'atc', label: 'Clock' }
					]}
					bind:value={() => (setup.game === 'x01' ? setup.start : setup.game), pickGame}
				/>

				<div class="group">
					<span class="gl" id="legs-l">Legs</span>
					<div class="stepper-row">
						<span class="first">First to</span>
						<Stepper
							label="First to how many legs"
							unit="leg"
							min={1}
							max={MAX_LEGS}
							bind:value={setup.legsToWin}
						/>
					</div>
				</div>

				<div class="group">
					<label class="switch">
						<input type="checkbox" role="switch" bind:checked={setup.playSets} />
						<span class="track" aria-hidden="true"><span class="thumb"></span></span>
						<span class="sw-text">Play sets</span>
					</label>
					{#if setup.playSets}
						<div class="stepper-row">
							<span class="first">First to</span>
							<Stepper
								label="First to how many sets"
								unit="set"
								min={1}
								max={MAX_SETS}
								bind:value={setup.setsToWin}
							/>
						</div>
					{/if}
				</div>

				{#if setup.game === 'cricket'}
					<div>
						<Segmented
							legend="Scoring"
							name="scoring"
							options={[
								{ value: 'standard', label: 'Standard' },
								{ value: 'cutthroat', label: 'Cutthroat' },
								{ value: 'none', label: 'No points' }
							]}
							bind:value={setup.scoring}
						/>
						<p class="scoring-help">{SCORING_HELP[setup.scoring]}</p>
					</div>
				{:else if setup.game === 'atc'}
					<div>
						<Segmented
							legend="What counts"
							name="advance"
							options={[
								{ value: 'one', label: 'Any hit' },
								{ value: 'multiplier', label: 'Skip ahead' },
								{ value: 'doubles', label: 'Doubles' }
							]}
							bind:value={setup.advance}
						/>
						<p class="scoring-help">{ADVANCE_HELP[setup.advance]}</p>
					</div>
					<div class="group">
						<label class="switch">
							<input type="checkbox" role="switch" bind:checked={setup.bull} />
							<span class="track" aria-hidden="true"><span class="thumb"></span></span>
							<span class="sw-text">Finish on the bull</span>
						</label>
					</div>
				{:else}
					<Segmented
						legend="Finish"
						name="out"
						options={[
							{ value: 'double', label: 'Double out' },
							{ value: 'straight', label: 'Straight out' },
							{ value: 'master', label: 'Master out' }
						]}
						bind:value={setup.outRule}
					/>

					<div>
						<button
							type="button"
							class="more"
							aria-expanded={moreRules}
							aria-controls="more-rules"
							onclick={() => (moreRules = !moreRules)}
						>
							<svg
								class:open={moreRules}
								viewBox="0 0 24 24"
								width="20"
								height="20"
								aria-hidden="true"
							>
								<path d="M9 6l6 6-6 6" />
							</svg>
							More rules
							{#if !moreRules && setup.inRule === 'double'}<span class="sub">Double in</span>{/if}
						</button>
						{#if moreRules}
							<div id="more-rules" class="more-body">
								<Segmented
									legend="Start"
									name="in"
									options={[
										{ value: 'straight', label: 'Straight in' },
										{ value: 'double', label: 'Double in' }
									]}
									bind:value={setup.inRule}
								/>
							</div>
						{/if}
					</div>
				{/if}

				{#if leagues.length > 0}
					<fieldset class="league">
						<legend>League</legend>
						<label class="opt">
							<input
								type="radio"
								name="league"
								checked={setup.leagueId === null}
								onchange={() => (setup.leagueId = null)}
							/>
							<span>No league (quick play)</span>
						</label>
						{#each leagues as l (l.id)}
							<label class="opt">
								<input
									type="radio"
									name="league"
									checked={setup.leagueId === l.id}
									onchange={() => (setup.leagueId = l.id)}
								/>
								<span>{l.name}</span>
							</label>
						{/each}
						{#if league && outsiders.length === 0}
							<p class="note">
								Only players in {league.name} can play this match.
							</p>
						{/if}
					</fieldset>
				{/if}
			</section>
		</div>
		<div class="bar">
			<p class="summary" aria-live="polite">{summary}</p>
			<div class="bar-end">
				{#if startError}<p class="error" role="alert">{startError}</p>{/if}
				{#if lacking && setup.order.length > 0}<p class="error" role="alert">{lacking}</p>{/if}
				<button
					type="button"
					class="btn btn-main start"
					disabled={lacking !== null || starting}
					onclick={start}
				>
					{starting ? 'Starting...' : 'Start match'}
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.wrap {
		width: 100%;
		max-width: 76rem;
		margin: 0 auto;
		padding: var(--space-5) var(--space-5) var(--space-6);
	}

	h1 {
		margin-bottom: var(--space-5);
		font-size: clamp(2rem, 4vw, 2.75rem);
		letter-spacing: -0.02em;
	}

	h2 {
		font-size: 1.5rem;
	}

	.scoring-help {
		margin-top: var(--space-2);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: var(--space-6);
		align-items: start;
	}

	@media (max-width: 860px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-5);
		}
	}

	.hint {
		margin: var(--space-2) 0 var(--space-4);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	/* Players */
	.chips {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (max-width: 520px) {
		.chips {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.chip {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: 64px;
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
		border: 2px solid var(--line);
		border-radius: var(--radius-round);
		background: transparent;
		text-align: left;
		cursor: pointer;
	}

	.chip.on {
		border-color: var(--brass);
		background: var(--slate-2);
	}

	.chip[disabled] {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.label {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.15;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.25rem;
		font-weight: 600;
	}

	.sub {
		color: var(--muted);
		font-size: 0.9375rem;
	}

	.sub.warn {
		color: var(--flight);
		font-weight: 600;
	}

	.order {
		flex: none;
		width: 36px;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-round);
		font-size: 1.25rem;
		font-weight: 700;
	}

	.chip.on .order {
		background: var(--brass);
		color: var(--slate);
	}

	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	.order-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		margin: var(--space-5) 0 var(--space-2);
	}

	h3 {
		font-size: 1.25rem;
	}

	.add,
	.adds {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	.computers {
		margin: var(--space-5) 0 var(--space-3);
	}

	.own {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	.own label {
		font-weight: 600;
	}

	.own input {
		width: 5rem;
		min-height: 56px;
		padding: 0 var(--space-3);
		border: 2px solid var(--line);
		border-radius: var(--radius-key);
		background: transparent;
		color: inherit;
		font-size: 1.25rem;
	}

	.own-error {
		flex-basis: 100%;
		margin: 0;
		color: var(--flight);
		font-weight: 600;
	}

	.btn.small {
		min-height: 48px;
		padding: 0 var(--space-4);
		font-size: 1rem;
	}

	.order-list {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--line);
	}

	.order-list li {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		border-bottom: 1px solid var(--line);
		background: var(--slate);
		user-select: none;
		-webkit-user-select: none;
	}

	.order-list li.moving {
		transition: transform 150ms ease;
	}

	.order-list li.held {
		z-index: 2;
		border-radius: var(--radius-key);
		box-shadow: 0 10px 24px rgb(0 0 0 / 0.4);
		background: var(--slate-2);
	}

	.order-list li.settling {
		transition: transform 150ms ease;
	}

	.grip {
		flex: none;
		width: 52px;
		height: 56px;
		padding: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 0;
		border-radius: var(--radius-key);
		background: transparent;
		color: var(--muted);
		cursor: grab;
		touch-action: none;
	}

	.grip svg {
		fill: currentColor;
	}

	.held .grip {
		color: var(--brass);
		cursor: grabbing;
	}

	.grip:focus-visible {
		outline: 3px solid var(--brass);
		outline-offset: -3px;
	}

	.n {
		width: 2ch;
		color: var(--brass);
		font-size: 1.5rem;
		font-weight: 700;
	}

	.nm {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1.1875rem;
	}

	.order-help {
		margin-top: var(--space-2);
		color: var(--muted);
		font-size: 0.9375rem;
	}

	@media (prefers-reduced-motion: reduce) {
		.order-list li.moving,
		.order-list li.settling {
			transition: none;
		}
	}

	/* Rules */
	.rules {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.gl {
		display: block;
		margin-bottom: var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
	}

	.stepper-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	.first {
		color: var(--muted);
		font-size: 1.125rem;
	}

	.group {
		display: flex;
		flex-direction: column;
	}

	.switch {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		margin-bottom: var(--space-2);
		cursor: pointer;
		align-self: flex-start;
	}

	.switch input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.track {
		flex: none;
		width: 64px;
		height: 36px;
		padding: 3px;
		border: 2px solid var(--line);
		border-radius: var(--radius-round);
		transition: background-color 0.12s;
	}

	.thumb {
		display: block;
		width: 26px;
		height: 26px;
		border-radius: var(--radius-round);
		background: var(--muted);
		transition: transform 0.12s;
	}

	.switch input:checked + .track {
		border-color: var(--brass);
		background: var(--brass);
	}

	.switch input:checked + .track .thumb {
		transform: translateX(28px);
		background: var(--slate);
	}

	.switch input:focus-visible + .track {
		outline: 3px solid var(--brass);
		outline-offset: 3px;
	}

	.sw-text {
		font-size: 1.125rem;
		font-weight: 600;
	}

	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 56px;
		padding: 0;
		border: 0;
		background: transparent;
		font-size: 1.125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.more svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: transform 0.12s;
	}

	.more svg.open {
		transform: rotate(90deg);
	}

	.more .sub {
		margin-left: var(--space-2);
		font-weight: 400;
	}

	.more-body {
		margin-top: var(--space-2);
	}

	.league {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.league legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-size: 1.125rem;
		font-weight: 600;
	}

	.opt {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		font-size: 1.1875rem;
		cursor: pointer;
	}

	.opt input {
		flex: none;
		width: 28px;
		height: 28px;
		margin: 0;
		accent-color: var(--brass);
	}

	.note {
		margin-top: var(--space-2);
		color: var(--muted);
		font-size: 1.0625rem;
	}

	.bar {
		position: sticky;
		bottom: calc(65px + env(safe-area-inset-bottom));
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-5);
		margin-top: var(--space-5);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--line);
		background: var(--slate);
	}

	.summary {
		flex: 1 1 16rem;
		min-width: 0;
		color: var(--muted);
		font-size: 1.125rem;
	}

	.bar-end {
		flex: 0 1 28rem;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.start {
		min-height: 72px;
		font-family: var(--font-display);
		font-size: 1.625rem;
	}
</style>
