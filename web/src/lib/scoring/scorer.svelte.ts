// The scoring screen's state. Every input is applied locally first; the outbox carries it to the
// server in the background. Rules come from the engine, queue logic from the outbox.
import {
	abortMatch,
	createMatch,
	getMatch,
	postTurn,
	undoLastTurn,
	type MatchOut
} from '#lib/api/matches.ts';
import { createLink, deleteLink, getLink, sendDarts } from '#lib/api/watch.ts';
import { isAtc } from '#lib/engine/atc.ts';
import { throwDart } from '#lib/engine/computer.ts';
import { isCricket, MAX_MARKS } from '#lib/engine/cricket.ts';
import type { Suggestion } from '#lib/engine/checkout.ts';
import { isX01, judgeOf, replay, type MatchView, type Turn } from '#lib/engine/match.ts';
import {
	applyTurn,
	dart,
	dartPoints,
	MAX_DARTS,
	type Dart,
	type X01Config
} from '#lib/engine/x01.ts';
import { within } from '#lib/within.ts';
import { demoMatch, type DemoRule } from './demo.ts';
import { forgetMatch, outboxKey, savedMatch, saveMatch } from './saved.ts';
import {
	checkTotal,
	dartFor,
	enterDart,
	MISS,
	pressBackspace,
	pressDigit,
	toggleModifier,
	type Modifier,
	type TotalCheck
} from './input.ts';
import { LiveDarts } from './livedarts.ts';
import {
	applyQueue,
	matchStats,
	serverTurns,
	suggestFor,
	type LocalTurn,
	type SeatStats
} from './model.ts';
import { Outbox, type Op, type SendResult } from './outbox.ts';
import { restorePending, sendUndo, undoOnce, type Undone } from './undo.ts';

const MODES = ['board', 'tap', 'total'] as const;
export type InputMode = (typeof MODES)[number];
export type SyncState = 'saved' | 'saving' | 'offline';
export type Flash =
	| { kind: 'bust'; seat: number; remaining: number }
	| { kind: 'leg'; seat: number; checkout: number | null }
	| { kind: 'max'; seat: number };

/** The score of one seat moved from `from` to `to`; drives the count. */
export interface Change {
	n: number;
	seat: number;
	from: number;
	to: number;
}

/** A dart taken back: the chip of slot `slot` shrinks away. */
export interface Ghost {
	n: number;
	slot: number;
	dart: Dart;
}

const BUST_MS = 1000;
const LEG_MS = 2400;
const MAX_MS = 700;
/** A complete turn cannot be confirmed sooner, so a double tap on the last dart does not skip the check. */
const CONFIRM_AFTER_MS = 350;

/** A saved match opens after this long without an answer. */
const LOAD_WAIT_MS = 3000;
const RECONNECT_MS = 5000;

/** No answer, a server error, or signed out: the match on this device is still the best there is. */
function unreachable(reply: { ok: boolean; status?: number | null }): boolean {
	if (reply.ok) return false;
	return reply.status == null || reply.status >= 500 || reply.status === 401;
}

function store(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

function remember(key: string, value: string | null) {
	try {
		if (value === null) store()?.removeItem(key);
		else store()?.setItem(key, value);
	} catch {
		// Not remembered; the match still works.
	}
}

function recall(key: string): string | null {
	try {
		return store()?.getItem(key) ?? null;
	} catch {
		return null;
	}
}

/** A failed call: no answer or a server error is retried later, anything else is final. */
function failed(status: number | null, detail: string): SendResult<MatchOut> {
	return status === null || status >= 500 || status === 401
		? { status: 'offline' }
		: { status: 'rejected', detail };
}

export class Scorer {
	readonly matchId: number;
	readonly demo: boolean;
	#demoSeats: number;
	#demoRule: DemoRule | null;

	status = $state<'loading' | 'ready' | 'failed'>('loading');
	failure = $state('');
	match = $state.raw<MatchOut | null>(null);
	turns = $state.raw<LocalTurn[]>([]);
	pending = $state.raw<Dart[]>([]);
	mode = $state<InputMode>('board');
	modifier = $state<Modifier>('single');
	/** Index of the dart chip being corrected. */
	selected = $state<number | null>(null);
	digits = $state('');
	flash = $state.raw<Flash | null>(null);
	notice = $state('');
	queued = $state(0);
	phase = $state<'idle' | 'sending' | 'offline'>('idle');
	/** True once the person has entered something, so nothing animates on first load. */
	touched = $state(false);
	change = $state.raw<Change | null>(null);
	ghost = $state.raw<Ghost | null>(null);
	#cueCount = 0;
	#completedAt = 0;

	/** Token of the watch link, null when the match is not shared, undefined when it cannot be. */
	link = $state<string | null | undefined>(undefined);
	#live: LiveDarts;

	/** Opened from the copy on this device; nothing is sent until the server's version was compared. */
	detached = $state(false);
	#reconnecting = false;
	#gone = false;
	#retry: ReturnType<typeof setTimeout> | undefined;

	#outbox: Outbox<MatchOut>;
	#flashTimer: ReturnType<typeof setTimeout> | undefined;

	/** `demoSeats` above 0 allows the in-memory demo match with that many players when the API fails. */
	constructor(matchId: number, demoSeats = 0, demoRule: DemoRule | null = null) {
		const demo = demoSeats > 0;
		this.matchId = matchId;
		this.demo = demo;
		this.#demoSeats = demoSeats;
		this.#demoRule = demoRule;
		const saved = recall(`dartboard.mode.${matchId}`) ?? recall('dartboard.mode');
		this.mode = MODES.find((mode) => mode === saved) ?? 'board';
		this.#live = new LiveDarts((turn, darts) => sendDarts(matchId, turn, darts));
		this.#outbox = new Outbox<MatchOut>({
			key: outboxKey(matchId),
			storage: demo ? null : undefined,
			send: (op) => this.#send(op),
			onConflict: (match, rest) => this.#conflict(match, rest),
			onRejected: () =>
				void this.#reload('One turn was not accepted by the server and was removed.')
		});
		this.#outbox.subscribe(() => {
			this.queued = this.#outbox.size;
			this.phase = this.#outbox.phase;
		});
		this.queued = this.#outbox.size;
	}

	// Derived state ---------------------------------------------------------------------------

	config = $derived(this.match?.config ?? null);
	cricket = $derived(this.config !== null && isCricket(this.config));
	atc = $derived(this.config !== null && isAtc(this.config));
	seatCount = $derived(this.match?.players.length ?? 0);
	committed = $derived(this.turns.map((t) => t.turn));

	/** The match after the committed turns only. */
	base = $derived.by<MatchView | null>(() => {
		if (!this.config) return null;
		return replay(this.config, this.seatCount, this.committed);
	});

	/** Including the darts of the turn in progress. */
	view = $derived.by<MatchView | null>(() => {
		if (!this.config || !this.base) return null;
		if (this.pending.length === 0) return this.base;
		try {
			return replay(this.config, this.seatCount, this.committed, { darts: this.pending });
		} catch {
			return this.base;
		}
	});

	stats = $derived.by<SeatStats[]>(() =>
		this.config ? matchStats(this.config, this.seatCount, this.committed) : []
	);

	/** The turn is over (three darts, bust or checkout) and waits to be checked and confirmed. */
	complete = $derived(
		this.pending.length === MAX_DARTS ||
			Boolean(this.view?.pendingResult?.isBust || this.view?.pendingResult?.isCheckout)
	);

	/** What confirming the complete turn leads to. */
	nextLabel = $derived.by<string>(() => {
		if (this.complete && this.config && this.view?.pendingResult?.isCheckout) {
			const turn: Turn = { darts: this.pending };
			const after = replay(this.config, this.seatCount, [...this.committed, turn]);
			return after.matchFinished ? 'Finish match' : 'Next leg';
		}
		return this.seatCount === 1 ? 'Next turn' : 'Next player';
	});

	finished = $derived(Boolean(this.base?.matchFinished));
	locked = $derived(this.finished || this.match?.status === 'aborted');

	/** Average of the computer that is up, null while a person throws. */
	computer = $derived.by<number | null>(() => {
		if (this.locked || !this.base) return null;
		return this.match?.players[this.base.currentSeat].computerAverage ?? null;
	});

	/** Undo works from anywhere, down to the first dart a person threw. */
	undoable = $derived(
		this.status === 'ready' &&
			this.match?.status !== 'aborted' &&
			((this.pending.length > 0 && this.computer === null) ||
				this.stats.some((s, seat) => s.last && !this.match?.players[seat].computerAverage))
	);

	/** Points of the turn so far (marks in Cricket, numbers in Around the Clock), or null while a total is typed and no dart is down. */
	turnTotal = $derived.by<number | 'Bust' | null>(() => {
		if (this.cricket || this.atc) return this.view?.turnMarks ?? 0;
		if (this.view?.pendingResult?.isBust) return 'Bust';
		const sum = this.pending.reduce((total, d) => total + dartPoints(d), 0);
		return this.mode !== 'total' || sum > 0 ? sum : null;
	});

	/** What to throw with the darts still in hand: a finish, or a setup for the next visit. */
	suggestion = $derived.by<Suggestion | null>(() => {
		return this.view && !this.locked ? suggestFor(this.view, this.match!.players) : null;
	});

	totalCheck = $derived.by<TotalCheck>(() => {
		const { base, config } = this;
		if (!base || !config || !isX01(config)) return { ok: false, message: null };
		return checkTotal(this.digits, base.seats[base.currentSeat].remaining, config);
	});

	sync = $derived<SyncState>(
		this.detached || this.phase === 'offline'
			? 'offline'
			: this.queued > 0 || this.phase === 'sending'
				? 'saving'
				: 'saved'
	);

	// Loading ---------------------------------------------------------------------------------

	/** `offline`: the server is known to be out of reach, so the saved match opens at once. */
	async load(offline = false): Promise<void> {
		this.status = 'loading';
		let match: MatchOut;
		const saved = this.demo ? null : savedMatch(this.matchId);
		const loaded = !saved
			? await getMatch(this.matchId)
			: offline
				? null
				: await within(getMatch(this.matchId), LOAD_WAIT_MS);
		if (saved && (!loaded || unreachable(loaded))) {
			match = saved;
			this.detached = true;
		} else if (!loaded) {
			return;
		} else if (loaded.ok) {
			match = loaded.data;
		} else if (this.demo) {
			match = demoMatch(this.#demoSeats, this.#demoRule);
		} else {
			if (loaded.status === 404) forgetMatch(this.matchId);
			this.failure =
				loaded.status === 404 ? 'This match does not exist.' : `${loaded.message} Try again.`;
			this.status = 'failed';
			return;
		}
		this.#adopt(match, this.#outbox.ops);
		this.#restorePending();
		this.status = 'ready';
		this.flush();
		if (this.detached) return;
		this.link = this.demo ? null : await getLink(this.matchId);
		this.#showDarts();
	}

	#save(match: MatchOut) {
		if (!this.demo) saveMatch(match);
	}

	#adopt(match: MatchOut, ops: readonly Op[]): number {
		const merged = applyQueue(match, ops);
		if (!this.detached) this.#save(match);
		this.match = match;
		this.turns = merged.turns;
		if (merged.ops.length !== ops.length || merged.ops.some((op, i) => op !== ops[i])) {
			this.#outbox.replace(merged.ops);
		}
		return merged.dropped;
	}

	#restorePending() {
		this.pending = [];
		const text = this.demo ? null : recall(`dartboard.pending.${this.matchId}`);
		if (!text || !this.base || !this.config || this.locked) return;
		try {
			const saved = JSON.parse(text) as Dart[];
			this.pending = restorePending(saved, judgeOf(this.base));
		} catch {
			this.#savePending();
		}
	}

	#savePending() {
		this.#showDarts();
		if (this.demo) return;
		remember(
			`dartboard.pending.${this.matchId}`,
			this.pending.length > 0 ? JSON.stringify(this.pending) : null
		);
	}

	// Watching --------------------------------------------------------------------------------

	#showDarts() {
		if (this.demo) return;
		if (this.link) this.#live.push(this.turns.length, this.pending);
		else if (this.link === null && this.pending.length === 1) void this.#findLink();
	}

	/** Somebody may have started watching on another screen, so ask once per turn. */
	async #findLink() {
		const link = await getLink(this.matchId);
		if (!link || this.link !== null) return;
		this.link = link;
		this.#showDarts();
	}

	async share(): Promise<void> {
		this.link = this.demo ? 'demo-link-0123456789-0123456789' : await createLink(this.matchId);
		if (this.link) this.#showDarts();
		else this.notice = 'The link could not be made. Check the connection and try again.';
	}

	async unshare(): Promise<void> {
		if (this.demo || (await deleteLink(this.matchId))) this.link = null;
		else this.notice = 'Sharing could not be stopped. Check the connection and try again.';
	}

	// Sync ------------------------------------------------------------------------------------

	async #send(op: Op): Promise<SendResult<MatchOut>> {
		if (this.demo) return { status: 'ok' };
		try {
			if (op.kind === 'turn') {
				const { id, legIndex, seat, darts, total, clientTs } = op;
				const reply = await postTurn(this.matchId, { id, legIndex, seat, darts, total, clientTs });
				if (reply.status === 'ok') this.#save(reply.match);
				return reply.status === 'unavailable' ? { status: 'offline' } : reply;
			}
			return await sendUndo(op, {
				lastTurnId: async () => {
					const current = await getMatch(this.matchId);
					if (!current.ok) return failed(current.status, current.message);
					return { status: 'last', id: serverTurns(current.data).at(-1)?.id ?? null };
				},
				removeLast: async () => {
					const undone = await undoLastTurn(this.matchId);
					if (undone.ok) this.#save(undone.data);
					return undone.ok ? { status: 'ok' } : failed(undone.status, undone.message);
				}
			});
		} catch {
			return { status: 'offline' };
		}
	}

	#conflict(match: MatchOut, rest: readonly Op[]): Op[] {
		this.pending = [];
		this.selected = null;
		this.#savePending();
		const before = this.turns.length;
		const merged = applyQueue(match, rest);
		this.#save(match);
		this.match = match;
		this.turns = merged.turns;
		this.notice =
			merged.dropped > 0 || merged.turns.length < before
				? 'The scores changed on the server. Entries that no longer fit were removed.'
				: 'The scores were updated from the server.';
		return merged.ops;
	}

	async #reload(message: string) {
		const loaded = await getMatch(this.matchId);
		if (!loaded.ok) return; // Offline: the next conflict or reload will correct it.
		this.#adopt(loaded.data, this.#outbox.ops);
		this.notice = message;
	}

	/** Compares the match opened from this device with the server's, then sends what is waiting. */
	async #reconnect() {
		if (this.#reconnecting || this.#gone) return;
		clearTimeout(this.#retry);
		this.#reconnecting = true;
		const loaded = await getMatch(this.matchId);
		this.#reconnecting = false;
		if (this.#gone) return;
		if (loaded.ok) {
			const ops = this.#outbox.ops;
			const merged = applyQueue(loaded.data, ops);
			const same =
				merged.dropped === 0 &&
				merged.turns.length === this.turns.length &&
				merged.turns.every((turn, i) => turn.id === this.turns[i].id);
			this.detached = false;
			if (same) this.#adopt(loaded.data, ops);
			else this.#outbox.replace(this.#conflict(loaded.data, ops));
			this.flush();
			this.link = await getLink(this.matchId);
			this.#showDarts();
		} else if (unreachable(loaded)) {
			this.#retry = setTimeout(() => void this.#reconnect(), RECONNECT_MS);
		} else {
			this.detached = false;
			if (loaded.status === 404) forgetMatch(this.matchId);
			this.failure = loaded.status === 404 ? 'This match does not exist.' : loaded.message;
			this.status = 'failed';
		}
	}

	flush() {
		if (this.detached) void this.#reconnect();
		else void this.#outbox.flush();
	}

	dispose() {
		this.#gone = true;
		clearTimeout(this.#retry);
		clearTimeout(this.#flashTimer);
		this.#outbox.dispose();
	}

	// Input -----------------------------------------------------------------------------------

	setMode(mode: InputMode) {
		if (this.complete) return;
		this.mode = mode;
		this.digits = '';
		this.selected = null;
		this.modifier = 'single';
		remember(`dartboard.mode.${this.matchId}`, mode);
		remember('dartboard.mode', mode);
	}

	toggle(which: 'double' | 'treble') {
		if (this.#handsOff) return;
		this.modifier = toggleModifier(this.modifier, which);
	}

	/** Nothing to enter: the match is over or a computer throws. */
	get #handsOff(): boolean {
		return this.locked || this.computer !== null;
	}

	pressNumber(segment: number) {
		if (this.#handsOff) return;
		const d = dartFor(segment, this.modifier);
		if (d) this.#enter(d);
	}

	/** A dart with its ring already chosen, as on the one-tap pad. */
	pressDart(segment: number, multiplier: number) {
		if (!this.#handsOff) this.#enter(dart(segment, multiplier));
	}

	pressMiss() {
		if (!this.#handsOff) this.#enter(MISS);
	}

	/** Not in Around the Clock: what a dart was thrown at depends on the darts before it. */
	selectChip(index: number) {
		if (this.atc || this.#handsOff || index >= this.pending.length) return;
		this.selected = this.selected === index ? null : index;
	}

	pressDigit(digit: number) {
		if (this.#handsOff) return;
		this.#begin();
		this.digits = pressDigit(this.digits, digit);
	}

	pressBackspace() {
		this.digits = pressBackspace(this.digits);
	}

	enterTotal() {
		const check = this.totalCheck;
		if (this.#handsOff || !check.ok) return;
		this.digits = '';
		this.#commit({ total: check.total });
	}

	/**
	 * Takes back one dart, or a whole total, from any state: also in the middle of a bust or leg
	 * moment and from the finished match. The turns of computers since then go with it. Only the start
	 * of the match has nothing left to undo.
	 */
	undo() {
		if (!this.undoable) return;
		this.#begin();
		this.selected = null;
		this.digits = '';
		const base = this.base;
		const seatBefore = this.view?.currentSeat ?? 0;
		const liveBefore = this.view?.seats[seatBefore].liveRemaining ?? 0;
		let done: Undone;
		let queued = false;
		do {
			done = undoOnce({ turns: this.turns, pending: this.pending }, this.#outbox, () =>
				crypto.randomUUID()
			);
			queued ||= done.queued;
			this.turns = [...done.turns];
			this.pending = [...done.pending];
		} while (done.removed && this.computer !== null);
		if (queued) this.flush();
		this.#savePending();
		if (done.removed?.kind === 'dart') {
			this.ghost = {
				n: ++this.#cueCount,
				slot: this.pending.length,
				dart: done.removed.dart
			};
		}
		const view = this.view;
		if (view && base) {
			const seat = view.currentSeat;
			const from = seat === seatBefore ? liveBefore : base.seats[seat].remaining;
			this.change = { n: ++this.#cueCount, seat, from, to: view.seats[seat].liveRemaining };
		}
	}

	#begin() {
		this.touched = true;
		this.flash = null;
		this.ghost = null;
		clearTimeout(this.#flashTimer);
	}

	#enter(d: Dart) {
		const base = this.base;
		if (this.locked || !base || !this.config) return;
		if (this.complete && this.selected === null) return;
		this.#begin();
		const seat = base.currentSeat;
		const liveBefore = this.view?.seats[seat].liveRemaining ?? base.seats[seat].remaining;
		const entered = enterDart(this.pending, d, judgeOf(base), this.selected);
		this.selected = null;
		this.modifier = 'single';
		this.pending = entered.darts;
		this.#savePending();
		const liveAfter = this.view?.seats[seat].liveRemaining ?? liveBefore;
		this.change = { n: ++this.#cueCount, seat, from: liveBefore, to: liveAfter };
		if (!entered.ended) return;
		this.#completedAt = Date.now();
		const before = base.seats[seat].remaining;
		if (entered.ended === 'bust') this.#show({ kind: 'bust', seat, remaining: before }, BUST_MS);
		else if (
			this.cricket
				? this.turnTotal === MAX_MARKS
				: entered.ended === 'darts' && before - liveAfter === 180
		) {
			this.#show({ kind: 'max', seat }, MAX_MS);
		}
	}

	/** Confirms the complete turn: it counts, and the next player is up. */
	next() {
		if (this.#handsOff || !this.complete) return;
		if (Date.now() - this.#completedAt < CONFIRM_AFTER_MS) return;
		this.selected = null;
		this.modifier = 'single';
		this.#commit({ darts: [...this.pending] });
	}

	/** The computer that is up throws its next dart, or hands over after its last one. */
	playComputer() {
		if (this.computer === null || !this.view) return;
		if (this.complete) this.#commit({ darts: [...this.pending] });
		else this.#enter(throwDart(this.view, this.computer, this.matchId));
	}

	/** Finishes the computer's turn at once. */
	skipComputer() {
		if (this.computer === null) return;
		while (!this.complete) this.playComputer();
		this.playComputer();
	}

	#commit(input: { darts: Dart[] } | { total: number }) {
		const base = this.base;
		const config = this.config;
		if (!base || !config) return;
		this.#begin();
		const seat = base.currentSeat;
		const before = base.seats[seat].remaining;
		const result =
			'darts' in input ? judgeOf(base)(input.darts) : applyTurn(before, config as X01Config, input);
		const turn: Turn = 'darts' in input ? { darts: input.darts } : { total: input.total };
		const id = crypto.randomUUID();
		this.turns = [...this.turns, { id, turn }];
		this.pending = [];
		this.#savePending();
		this.#outbox.enqueue({
			kind: 'turn',
			id,
			legIndex: base.legIndex,
			seat,
			...input,
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a timestamp, not reactive state
			clientTs: new Date().toISOString()
		});
		this.flush();

		const after = this.base;
		const legWon = result.isCheckout && after && !after.matchFinished;
		// Darts were counted down while they were entered, and a bust or 180 had its moment then.
		const shown = 'darts' in input;
		this.change =
			shown || legWon
				? null
				: {
						n: ++this.#cueCount,
						seat,
						from: before,
						to: result.remainingAfter
					};
		if (legWon)
			this.#show({ kind: 'leg', seat, checkout: config && isX01(config) ? before : null }, LEG_MS);
		else if (shown) return;
		else if (result.isBust) this.#show({ kind: 'bust', seat, remaining: before }, BUST_MS);
		else if (!result.isCheckout && before - result.remainingAfter === 180) {
			this.#show({ kind: 'max', seat }, MAX_MS);
		}
	}

	#show(flash: Flash, ms: number) {
		this.flash = flash;
		this.#flashTimer = setTimeout(() => (this.flash = null), ms);
	}

	// Leaving ---------------------------------------------------------------------------------

	/** Starts the same match again. `first` is the seat that throws first; the order stays the same. */
	async rematch(first = 0): Promise<MatchOut | null> {
		const match = this.match;
		if (!match) return null;
		if (this.demo) return demoMatch(this.#demoSeats, this.#demoRule);
		const created = await createMatch({
			mode: match.mode,
			config: match.config,
			playerIds: [...match.players.slice(first), ...match.players.slice(0, first)].map(
				(p) => p.playerId
			),
			leagueId: match.league?.id ?? null,
			rematchOf: Number(match.id)
		});
		if (created.ok) return created.data;
		this.notice = `The rematch could not be started. ${created.message}`;
		return null;
	}

	async abort(): Promise<boolean> {
		if (this.demo) return true;
		if (this.detached) await this.#reconnect();
		else await this.#outbox.flush();
		if (this.detached || this.#outbox.size > 0) {
			this.notice = 'The match cannot be ended while scores are still waiting to be saved.';
			return false;
		}
		const ended = await abortMatch(this.matchId);
		if (ended.ok) {
			this.#save(ended.data);
			this.match = ended.data;
			return true;
		}
		this.notice = `The match could not be ended. ${ended.message}`;
		return false;
	}

	resetDemo() {
		this.#adopt(demoMatch(this.#demoSeats, this.#demoRule), []);
		this.pending = [];
		this.flash = null;
		this.digits = '';
		this.change = null;
		this.ghost = null;
	}
}
