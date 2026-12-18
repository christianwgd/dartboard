// Undo without any UI: one press takes back one dart, or a whole total-entry turn, all the way to
// the first dart of the match. The local state changes first; the outbox carries the undo to the
// server in order, and never deletes more than was asked for.
import type { Dart } from '#lib/engine/x01.ts';
import { enterDart } from './input.ts';
import type { X01Config } from '#lib/engine/x01.ts';
import type { LocalTurn } from './model.ts';
import type { Op, SendResult, UndoOp } from './outbox.ts';

/** What the outbox offers to undo. */
export interface UndoQueue {
	/** Takes back a queued turn that was not sent yet; false when an undo has to be queued. */
	cancelTurn(id: string): boolean;
	enqueue(op: Op): void;
}

export interface Hand {
	turns: readonly LocalTurn[];
	/** Darts of the turn in progress. */
	pending: readonly Dart[];
}

export type Removed =
	{ kind: 'dart'; dart: Dart } | { kind: 'turn'; turn: LocalTurn; darts: number } | null;

export interface Undone extends Hand {
	removed: Removed;
	/** True when an undo operation was queued for the server. */
	queued: boolean;
}

/** Undo is possible until the first dart of the match is taken back. */
export function canUndo(hand: Hand): boolean {
	return hand.pending.length > 0 || hand.turns.length > 0;
}

/**
 * One press of Undo. A turn of darts comes back as its darts minus the last one, so the player can
 * carry on from there; a total comes back whole.
 */
export function undoOnce(hand: Hand, queue: UndoQueue, newId: () => string): Undone {
	if (hand.pending.length > 0) {
		return {
			turns: hand.turns,
			pending: hand.pending.slice(0, -1),
			removed: { kind: 'dart', dart: hand.pending[hand.pending.length - 1] },
			queued: false
		};
	}
	const last = hand.turns.at(-1);
	if (!last) return { ...hand, removed: null, queued: false };
	let queued = false;
	if (!queue.cancelTurn(last.id)) {
		queue.enqueue({ kind: 'undo', id: newId(), turnId: last.id });
		queued = true;
	}
	const darts = last.turn.darts;
	const count = darts ? darts.length : 1;
	return {
		turns: hand.turns.slice(0, -1),
		pending: darts && darts.length > 1 ? darts.slice(0, -1) : [],
		removed:
			darts && darts.length > 0
				? { kind: 'dart', dart: darts[darts.length - 1] }
				: { kind: 'turn', turn: last, darts: count },
		queued
	};
}

/**
 * The darts saved for the turn in progress, if they still fit the score left. Returns the darts of
 * the turn when every one of them is valid, otherwise an empty list. The last one may have ended the
 * turn: it then still waits to be confirmed.
 */
export function restorePending(
	saved: readonly Dart[],
	remaining: number,
	config: X01Config
): Dart[] {
	let current: Dart[] = [];
	for (const [i, d] of saved.entries()) {
		const result = enterDart(current, d, remaining, config);
		if (result.ended !== null && i < saved.length - 1) return [];
		current = result.darts;
	}
	return current;
}

/** What the server is asked: the id of its last turn (null when it has none), or a failure. */
export interface UndoServer<M> {
	lastTurnId(): Promise<{ status: 'last'; id: string | null } | SendResult<M>>;
	removeLast(): Promise<SendResult<M>>;
}

/**
 * Sends one queued undo. The first attempt may have gone through with its answer lost, so the turn
 * is only removed while it is still the last one on the server; otherwise there is nothing to do.
 */
export async function sendUndo<M>(op: UndoOp, server: UndoServer<M>): Promise<SendResult<M>> {
	const last = await server.lastTurnId();
	if (last.status !== 'last') return last;
	if (last.id !== op.turnId) return { status: 'ok' };
	return server.removeLast();
}
