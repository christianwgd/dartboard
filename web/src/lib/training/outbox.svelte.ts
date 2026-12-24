// Finished training games on their way to the server. Only the last word on each game counts: its result,
// or that it was taken back. The server treats a repeated request as the same one, so retrying is safe.
import { api as defaultApi } from '#lib/api/default.ts';
import type { Api } from '#lib/api/client.ts';
import { errorText } from '#lib/api/client.ts';
import type { components } from '#lib/api/schema.d.ts';
import { read, write } from './saved.ts';

export type Result = components['schemas']['TrainingIn'];

const KEY = 'dartboard.training.outbox';
const RETRY_MS = 10_000;

export function createOutbox(api: Api) {
	/** By id of the game; null takes it back. */
	let queue = $state.raw<Record<string, Result | null>>(read(KEY) ?? {});
	let problem = $state('');
	let running: Promise<void> | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function change(next: Record<string, Result | null>) {
		queue = next;
		write(KEY, Object.keys(next).length > 0 ? next : null);
	}

	/** True when the server has dealt with it, for good or not. */
	async function send(id: string, result: Result | null): Promise<boolean> {
		const params = { path: { session_id: id } };
		try {
			const { error, response } = result
				? await api.PUT('/api/v1/training/sessions/{session_id}', { params, body: result })
				: await api.DELETE('/api/v1/training/sessions/{session_id}', { params });
			if (response.ok) return true;
			// Signed out or the server is in trouble: it can still work later.
			if (response.status === 401 || response.status >= 500) return false;
			problem = errorText(error, 'A training game could not be saved.');
			return true;
		} catch {
			return false;
		}
	}

	async function run() {
		for (;;) {
			const [id] = Object.keys(queue);
			if (id === undefined) return;
			const result = queue[id];
			if (!(await send(id, result))) {
				clearTimeout(timer);
				timer = setTimeout(() => void flush(), RETRY_MS);
				return;
			}
			// It may have changed while it was on its way; then the new word goes out next.
			if (queue[id] !== result) continue;
			const rest = { ...queue };
			delete rest[id];
			change(rest);
		}
	}

	function flush(): Promise<void> {
		return (running ??= run().finally(() => (running = null)));
	}

	return {
		get waiting() {
			return Object.keys(queue).length;
		},
		/** Why the server refused the last game it refused. */
		get problem() {
			return problem;
		},
		has: (id: string) => id in queue,
		put(id: string, result: Result | null) {
			problem = '';
			change({ ...queue, [id]: result });
			return flush();
		},
		flush
	};
}

export const outbox = createOutbox(defaultApi);
