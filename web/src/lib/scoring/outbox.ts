// Ordered queue of things the server has not acknowledged yet (new turns and undos). Input never
// waits for it: callers apply changes locally first, enqueue here, and this sends them in order,
// retrying with backoff while the network is down. The queue survives a reload via `storage`.
import type { Dart } from '#lib/engine/x01.ts';

export interface TurnOp {
	kind: 'turn';
	/** Client UUID; resending the same id is a no-op on the server. */
	id: string;
	legIndex: number;
	seat: number;
	darts?: Dart[];
	total?: number;
	clientTs: string;
}

/** Remove the last turn of the match, which must be `turnId` (checked again before sending). */
export interface UndoOp {
	kind: 'undo';
	id: string;
	turnId: string;
}

export type Op = TurnOp | UndoOp;

export type SendResult<M> =
	| { status: 'ok'; match?: M }
	/** The server disagrees with the local state; it sent its own version. */
	| { status: 'conflict'; match: M }
	/** The server will never accept this operation. */
	| { status: 'rejected'; detail: string }
	/** Network down or server error: try again later. */
	| { status: 'offline' };

export type Phase = 'idle' | 'sending' | 'offline';

export interface OutboxOptions<M> {
	key: string;
	storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
	/** Sends one operation. A rejected promise counts as offline. */
	send: (op: Op) => Promise<SendResult<M>>;
	/** Decides what survives a conflict: gets the server's match and the queue after the failed op. */
	onConflict: (match: M, rest: readonly Op[]) => Op[];
	onRejected?: (op: Op, detail: string) => void;
	/** Runs `fn` after `ms`; returns a cancel function. */
	schedule?: (fn: () => void, ms: number) => () => void;
	backoff?: readonly number[];
}

export const BACKOFF_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

function defaultSchedule(fn: () => void, ms: number): () => void {
	const handle = setTimeout(fn, ms);
	return () => clearTimeout(handle);
}

export class Outbox<M = unknown> {
	#queue: Op[] = [];
	#sending: Op | null = null;
	#phase: Phase = 'idle';
	#failures = 0;
	#cancelRetry: (() => void) | null = null;
	#running: Promise<void> | null = null;
	#listeners = new Set<() => void>();
	#options: OutboxOptions<M>;

	constructor(options: OutboxOptions<M>) {
		this.#options = options;
		this.#queue = this.#load();
	}

	get ops(): readonly Op[] {
		return this.#queue;
	}

	get size(): number {
		return this.#queue.length;
	}

	get phase(): Phase {
		return this.#phase;
	}

	subscribe(listener: () => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	enqueue(op: Op): void {
		this.#queue.push(op);
		this.#changed();
	}

	/**
	 * Takes back the turn `id` if it is the last thing in the queue and not on its way to the server.
	 * Returns false when the caller has to queue an undo instead.
	 */
	cancelTurn(id: string): boolean {
		const last = this.#queue.at(-1);
		if (!last || last.kind !== 'turn' || last.id !== id || last === this.#sending) return false;
		this.#queue.pop();
		this.#changed();
		return true;
	}

	/** Replaces the whole queue (after a conflict or when the server state was reloaded). */
	replace(ops: Op[]): void {
		this.#queue = ops;
		this.#changed();
	}

	/** Sends everything queued. Resolves when the queue is empty or the network failed again. */
	flush(): Promise<void> {
		this.#cancelRetry?.();
		this.#cancelRetry = null;
		this.#running ??= this.#run().finally(() => {
			this.#running = null;
		});
		return this.#running;
	}

	dispose(): void {
		this.#cancelRetry?.();
		this.#cancelRetry = null;
		this.#listeners.clear();
	}

	async #run(): Promise<void> {
		while (this.#queue.length > 0) {
			const op = this.#queue[0];
			this.#sending = op;
			this.#setPhase('sending');
			let result: SendResult<M>;
			try {
				result = await this.#options.send(op);
			} catch {
				result = { status: 'offline' };
			}
			this.#sending = null;

			if (result.status === 'offline') {
				this.#failures++;
				this.#setPhase('offline');
				this.#scheduleRetry();
				return;
			}
			this.#failures = 0;
			if (result.status === 'conflict') {
				this.#queue = this.#options.onConflict(result.match, this.#queue.slice(1));
			} else if (result.status === 'rejected') {
				this.#queue.shift();
				this.#options.onRejected?.(op, result.detail);
			} else {
				this.#queue.shift();
			}
			this.#save();
			this.#notify();
		}
		this.#setPhase('idle');
	}

	#scheduleRetry(): void {
		const steps = this.#options.backoff ?? BACKOFF_MS;
		const wait = steps[Math.min(this.#failures - 1, steps.length - 1)];
		const schedule = this.#options.schedule ?? defaultSchedule;
		this.#cancelRetry = schedule(() => {
			this.#cancelRetry = null;
			void this.flush();
		}, wait);
	}

	#setPhase(phase: Phase): void {
		this.#phase = phase;
		this.#notify();
	}

	#changed(): void {
		this.#save();
		this.#notify();
	}

	#notify(): void {
		for (const listener of this.#listeners) listener();
	}

	#storage() {
		if (this.#options.storage !== undefined) return this.#options.storage;
		return typeof localStorage === 'undefined' ? null : localStorage;
	}

	#load(): Op[] {
		try {
			const text = this.#storage()?.getItem(this.#options.key);
			const data: unknown = text ? JSON.parse(text) : [];
			return Array.isArray(data) ? (data as Op[]) : [];
		} catch {
			return [];
		}
	}

	#save(): void {
		try {
			const storage = this.#storage();
			if (!storage) return;
			if (this.#queue.length === 0) storage.removeItem(this.#options.key);
			else storage.setItem(this.#options.key, JSON.stringify(this.#queue));
		} catch {
			// Storage full or blocked: the queue still works until the page is closed.
		}
	}
}
