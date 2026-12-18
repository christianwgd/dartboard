import { describe, expect, it, vi } from 'vitest';
import { Outbox, type Op, type SendResult } from './outbox.ts';

function memory() {
	const data = new Map<string, string>();
	return {
		data,
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	};
}

const turn = (id: string, seat = 0): Op => ({
	kind: 'turn',
	id,
	legIndex: 0,
	seat,
	total: 60,
	clientTs: '2026-01-01T00:00:00Z'
});

function setup(results: SendResult<string>[] | ((op: Op) => SendResult<string>)) {
	const storage = memory();
	const sent: Op[] = [];
	const timers: { fn: () => void; ms: number }[] = [];
	let i = 0;
	const send = vi.fn(async (op: Op) => {
		sent.push(op);
		return typeof results === 'function'
			? results(op)
			: (results[i++] ?? { status: 'ok' as const });
	});
	const onConflict = vi.fn((_match: string, rest: readonly Op[]) =>
		rest.filter((o) => o.id !== 'x')
	);
	const onRejected = vi.fn();
	const make = () =>
		new Outbox<string>({
			key: 'k',
			storage,
			send,
			onConflict,
			onRejected,
			schedule: (fn, ms) => {
				const entry = { fn, ms };
				timers.push(entry);
				return () => {
					timers.splice(timers.indexOf(entry), 1);
				};
			}
		});
	return { storage, sent, timers, send, onConflict, onRejected, make, box: make() };
}

describe('Outbox', () => {
	it('sends queued turns in order and empties the queue', async () => {
		const { box, sent, storage } = setup([]);
		box.enqueue(turn('a'));
		box.enqueue(turn('b', 1));
		await box.flush();
		expect(sent.map((o) => o.id)).toEqual(['a', 'b']);
		expect(box.size).toBe(0);
		expect(box.phase).toBe('idle');
		expect(storage.data.has('k')).toBe(false);
	});

	it('persists the queue and a new outbox picks it up after a reload', () => {
		const { box, make } = setup([]);
		box.enqueue(turn('a'));
		const reloaded = make();
		expect(reloaded.ops.map((o) => o.id)).toEqual(['a']);
	});

	it('keeps the turn and retries with growing delays while offline', async () => {
		const { box, timers, sent } = setup([
			{ status: 'offline' },
			{ status: 'offline' },
			{ status: 'ok' }
		]);
		box.enqueue(turn('a'));
		await box.flush();
		expect(box.phase).toBe('offline');
		expect(box.size).toBe(1);
		expect(timers.map((t) => t.ms)).toEqual([1000]);

		timers.shift()!.fn();
		await box.flush();
		expect(timers.map((t) => t.ms)).toEqual([2000]);

		timers.shift()!.fn();
		await box.flush();
		expect(box.size).toBe(0);
		expect(timers).toHaveLength(0);
		// The same id is resent every time, which the server treats as a no-op.
		expect(sent.map((o) => o.id)).toEqual(['a', 'a', 'a']);
	});

	it('treats a thrown error as offline', async () => {
		const { box } = setup([]);
		const failing = new Outbox<string>({
			key: 'z',
			storage: null,
			send: () => Promise.reject(new Error('network')),
			onConflict: () => [],
			schedule: () => () => {}
		});
		failing.enqueue(turn('a'));
		await failing.flush();
		expect(failing.phase).toBe('offline');
		expect(failing.size).toBe(1);
		expect(box.size).toBe(0);
	});

	it('caps the backoff', async () => {
		const timers: number[] = [];
		const box = new Outbox<string>({
			key: 'z',
			storage: null,
			backoff: [10, 20],
			send: async () => ({ status: 'offline' }),
			onConflict: () => [],
			schedule: (_fn, ms) => {
				timers.push(ms);
				return () => {};
			}
		});
		box.enqueue(turn('a'));
		await box.flush();
		await box.flush();
		await box.flush();
		await box.flush();
		expect(timers).toEqual([10, 20, 20, 20]);
	});

	it('on a conflict lets the owner decide what is left of the queue', async () => {
		const { box, onConflict, sent } = setup([{ status: 'conflict', match: 'server' }]);
		box.enqueue(turn('a'));
		box.enqueue(turn('x', 1));
		box.enqueue(turn('c'));
		await box.flush();
		expect(onConflict).toHaveBeenCalledWith('server', [
			expect.objectContaining({ id: 'x' }),
			expect.objectContaining({ id: 'c' })
		]);
		// x was dropped by the owner, c was kept and sent.
		expect(sent.map((o) => o.id)).toEqual(['a', 'c']);
		expect(box.size).toBe(0);
	});

	it('drops a rejected turn and tells the owner', async () => {
		const { box, onRejected, sent } = setup([{ status: 'rejected', detail: 'no' }]);
		box.enqueue(turn('a'));
		box.enqueue(turn('b', 1));
		await box.flush();
		expect(onRejected).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), 'no');
		expect(sent.map((o) => o.id)).toEqual(['a', 'b']);
		expect(box.size).toBe(0);
	});

	it('cancels a queued last turn but not one that is being sent', async () => {
		let release: (r: SendResult<string>) => void = () => {};
		const box = new Outbox<string>({
			key: 'z',
			storage: null,
			send: () => new Promise((resolve) => (release = resolve)),
			onConflict: () => []
		});
		box.enqueue(turn('a'));
		box.enqueue(turn('b', 1));
		expect(box.cancelTurn('a')).toBe(false); // not the last
		expect(box.cancelTurn('b')).toBe(true);
		const done = box.flush();
		expect(box.cancelTurn('a')).toBe(false); // in flight
		release({ status: 'ok' });
		await done;
		expect(box.size).toBe(0);
	});

	it('runs one flush at a time', async () => {
		const { box, send } = setup([]);
		box.enqueue(turn('a'));
		await Promise.all([box.flush(), box.flush()]);
		expect(send).toHaveBeenCalledTimes(1);
	});

	it('notifies listeners and stops after unsubscribe', async () => {
		const { box } = setup([]);
		const listener = vi.fn();
		const stop = box.subscribe(listener);
		box.enqueue(turn('a'));
		expect(listener).toHaveBeenCalled();
		stop();
		listener.mockClear();
		box.enqueue(turn('b'));
		expect(listener).not.toHaveBeenCalled();
	});
});
