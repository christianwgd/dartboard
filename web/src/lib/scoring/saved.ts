// The matches scored on this device as the server last knew them. Together with the outbox they are
// enough to carry on without a connection.
import type { MatchOut } from '#lib/api/matches.ts';
import { applyQueue } from './model.ts';
import type { Op } from './outbox.ts';

const PREFIX = 'dartboard.match.';
export const outboxKey = (id: string | number) => `dartboard.outbox.${id}`;
/** Older ones are dropped, unless turns of them still wait to be sent. */
const KEEP = 5;

interface Entry {
	savedAt: number;
	match: MatchOut;
}

function storage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

function parse<T>(text: string | null | undefined): T | null {
	try {
		return text ? (JSON.parse(text) as T) : null;
	} catch {
		return null;
	}
}

function waiting(id: string | number): Op[] {
	const ops = parse<Op[]>(storage()?.getItem(outboxKey(id)));
	return Array.isArray(ops) ? ops : [];
}

/** Newest first. */
function entries(): Entry[] {
	const store = storage();
	if (!store) return [];
	return Object.keys(store)
		.filter((key) => key.startsWith(PREFIX))
		.map((key) => parse<Entry>(store.getItem(key)))
		.filter((entry): entry is Entry => Boolean(entry?.match?.legs))
		.sort((a, b) => b.savedAt - a.savedAt);
}

export function saveMatch(match: MatchOut): void {
	try {
		const entry: Entry = { savedAt: Date.now(), match };
		storage()?.setItem(PREFIX + match.id, JSON.stringify(entry));
		for (const { match: old } of entries().slice(KEEP)) {
			if (waiting(old.id).length === 0) forgetMatch(old.id);
		}
	} catch {
		// Storage full or blocked: the match needs the server to open again.
	}
}

export function savedMatch(id: string | number): MatchOut | null {
	const match = parse<Entry>(storage()?.getItem(PREFIX + id))?.match;
	return match?.legs ? match : null;
}

export function forgetMatch(id: string | number): void {
	try {
		storage()?.removeItem(PREFIX + id);
	} catch {
		// Nothing stored then.
	}
}

export function forgetMatches(): void {
	for (const { match } of entries()) forgetMatch(match.id);
}

export interface Resumable {
	id: string | number;
	names: string[];
	/** Turns and undos the server does not know yet. */
	waiting: number;
}

/** Matches to carry on with, and finished ones that still have something to send. */
export function resumable(): Resumable[] {
	return entries().flatMap(({ match }) => {
		const ops = applyQueue(match, waiting(match.id)).ops;
		if (match.status !== 'live' && ops.length === 0) return [];
		return [{ id: match.id, names: match.players.map((p) => p.displayName), waiting: ops.length }];
	});
}
