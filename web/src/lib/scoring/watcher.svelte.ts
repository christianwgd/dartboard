// Follows a match through its watch link: asks the server once a second and derives everything else
// from the turns, with the same engine as the scoring screen.
import type { Award } from '#lib/achievements.ts';
import type { MatchOut } from '#lib/api/matches.ts';
import { watch, type WatchReply } from '#lib/api/watch.ts';
import { isCricket, MAX_MARKS } from '#lib/engine/cricket.ts';
import { isX01, replay, type MatchView } from '#lib/engine/match.ts';
import type { Dart } from '#lib/engine/x01.ts';
import { matchStats, serverTurns, suggestFor, type SeatStats } from './model.ts';

const EVERY_MS = 1000;
/** Nothing happens in a match that is over, except that a rematch may start. */
const OVER_MS = 4000;
const FLASH_MS = { bust: 1600, max: 1600, leg: 3200, match: 3600 };
/** The winner and the figures come first. */
const CEREMONY_AFTER_MS = 11_000;
/** One lost answer is normal on Wi-Fi; only a second one in a row is worth a message. */
const LOST_AFTER = 2;

export interface Scene {
	match: MatchOut;
	view: MatchView;
	stats: SeatStats[];
}

export type Moment =
	| { kind: 'bust'; seat: number; remaining: number }
	| { kind: 'max'; seat: number }
	| { kind: 'leg' | 'match'; seat: number; checkout: number | null };

export function sceneOf(match: MatchOut, darts: readonly Dart[]): Scene {
	const turns = serverTurns(match).map((t) => t.turn);
	const seats = match.players.length;
	const stats = matchStats(match.config, seats, turns);
	let view = replay(match.config, seats, turns);
	if (darts.length > 0 && !view.matchFinished) {
		try {
			view = replay(match.config, seats, turns, { darts });
		} catch {
			// Darts that do not fit the score are left out; the turn itself will settle it.
		}
	}
	return { match, view, stats };
}

/** The darts in the board: those of the turn in progress, else of the turn before it. */
export function inBoard({ match, view }: Scene): { turn: string; darts: readonly Dart[] } {
	const pending = view.pending.length > 0;
	return {
		turn: `${match.id}-${view.turnCount - (pending ? 0 : 1)}`,
		darts: pending ? view.pending : (serverTurns(match).at(-1)?.turn.darts ?? [])
	};
}

/** False once everyone enters only totals: then nobody knows where the darts went. */
export function knowsDarts({ match, view }: Scene): boolean {
	const round = serverTurns(match).slice(-match.players.length);
	return view.pending.length > 0 || round.length === 0 || round.some((t) => t.turn.darts);
}

/** The latest turn with darts in it: its number, who threw it, and whether it was special. */
function latest({ match, view, stats }: Scene): { n: number; moment: Moment | null } {
	const seats = view.seats.length;
	const cricket = isCricket(match.config);
	if (view.pendingResult) {
		const seat = view.currentSeat;
		const { remaining, liveRemaining } = view.seats[seat];
		if (view.pendingResult.isBust) {
			return { n: view.turnCount, moment: { kind: 'bust', seat, remaining } };
		}
		const max = cricket ? view.turnMarks === MAX_MARKS : remaining - liveRemaining === 180;
		return { n: view.turnCount, moment: max ? { kind: 'max', seat } : null };
	}
	const n = view.turnCount - 1;
	if (n < 0 || view.lastLegWinner !== null) return { n, moment: null };
	const seat = (view.currentSeat + seats - 1) % seats;
	const last = stats[seat].last;
	if (last?.isBust) {
		return { n, moment: { kind: 'bust', seat, remaining: view.seats[seat].remaining } };
	}
	return { n, moment: last?.scored === (cricket ? MAX_MARKS : 180) ? { kind: 'max', seat } : null };
}

/** What just happened between two looks at the match, or null. Never replays a moment after an undo. */
export function momentBetween(before: Scene | null, after: Scene): Moment | null {
	if (!before || before.match.id !== after.match.id) return null;
	const won = after.view.lastLegWinner;
	if (won !== null) {
		if (after.view.turnCount <= before.view.turnCount) return null;
		const checkout = isX01(after.match.config) ? before.view.seats[won].remaining : null;
		return { kind: after.view.matchFinished ? 'match' : 'leg', seat: won, checkout };
	}
	const a = latest(before);
	const b = latest(after);
	if (!b.moment || b.n < a.n) return null;
	return b.n > a.n || a.moment?.kind !== b.moment.kind ? b.moment : null;
}

type Ask = (token: string, since: string) => Promise<WatchReply>;

export class Watcher {
	status = $state<'loading' | 'ready' | 'gone'>('loading');
	scene = $state.raw<Scene | null>(null);
	before = $state.raw<Scene | null>(null);
	moment = $state.raw<Moment | null>(null);
	lost = $state(false);
	/** What the match gave its players once it is over. */
	awards = $state.raw<Award[]>([]);
	/** True while they are handed out, which only happens to those who saw the match end. */
	ceremony = $state(false);
	/** They stay a secret until then. */
	surprise = $state(false);

	suggestion = $derived(
		this.scene && this.scene.match.status === 'live'
			? suggestFor(this.scene.view, this.scene.match.players)
			: null
	);

	#token: string;
	#ask: Ask;
	#version = '';
	#misses = 0;
	#running = false;
	#round = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#momentTimer: ReturnType<typeof setTimeout> | undefined;
	#ceremonyTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(token: string, ask: Ask = watch) {
		this.#token = token;
		this.#ask = ask;
	}

	start() {
		if (this.#running || this.status === 'gone') return;
		this.#running = true;
		void this.#look(++this.#round);
	}

	/** Also used while the page is hidden, so a forgotten tab asks for nothing. */
	stop() {
		this.#running = false;
		clearTimeout(this.#timer);
	}

	async #look(round: number): Promise<void> {
		const reply = await this.#ask(this.#token, this.#version);
		if (!this.#running || round !== this.#round) return;
		if (reply.status === 'gone') {
			this.status = 'gone';
			this.stop();
			return;
		}
		if (reply.status === 'offline') {
			this.#misses++;
		} else {
			this.#misses = 0;
			if (reply.status === 'new') this.#show(reply);
		}
		this.lost = this.#misses >= LOST_AFTER;
		const over = this.scene !== null && this.scene.match.status !== 'live';
		this.#timer = setTimeout(() => void this.#look(round), over || this.lost ? OVER_MS : EVERY_MS);
	}

	endCeremony() {
		this.ceremony = this.surprise = false;
	}

	#show(reply: Extract<WatchReply, { status: 'new' }>) {
		const scene = sceneOf(reply.match, reply.darts);
		const moment = momentBetween(this.scene, scene);
		this.#version = reply.version;
		this.before = this.scene;
		this.scene = scene;
		this.awards = reply.awards;
		this.status = 'ready';
		clearTimeout(this.#momentTimer);
		this.moment = moment;
		clearTimeout(this.#ceremonyTimer);
		this.ceremony = false;
		this.surprise = moment?.kind === 'match' && reply.awards.length > 0;
		if (this.surprise) {
			this.#ceremonyTimer = setTimeout(() => (this.ceremony = true), CEREMONY_AFTER_MS);
		}
		if (moment) {
			this.#momentTimer = setTimeout(() => (this.moment = null), FLASH_MS[moment.kind]);
		}
	}
}
