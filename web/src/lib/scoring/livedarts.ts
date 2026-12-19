// Sends the darts of the turn in progress to watchers: one request at a time, and only the latest
// state when darts come in faster than they can be sent.
import type { Dart } from '#lib/engine/x01.ts';

type Send = (turnNumber: number, darts: readonly Dart[]) => Promise<void>;

export class LiveDarts {
	#send: Send;
	#next: [number, readonly Dart[]] | null = null;
	#sent = -1;
	#busy = false;

	constructor(send: Send) {
		this.#send = send;
	}

	push(turnNumber: number, darts: readonly Dart[]): void {
		// A new turn without darts needs no request: recording the last one already cleared them.
		if (darts.length === 0 && turnNumber !== (this.#next?.[0] ?? this.#sent)) return;
		this.#next = [turnNumber, darts];
		if (!this.#busy) void this.#drain();
	}

	async #drain(): Promise<void> {
		this.#busy = true;
		while (this.#next) {
			const [turnNumber, darts] = this.#next;
			this.#next = null;
			this.#sent = turnNumber;
			await this.#send(turnNumber, darts);
		}
		this.#busy = false;
	}
}
