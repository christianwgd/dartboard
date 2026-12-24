// What training keeps on the device: the game under way, finished ones the server does not have yet, and
// who trains here, so a game can also start without a connection.
import type { Drill } from '#lib/engine/training.ts';
import type { Dart } from '#lib/engine/x01.ts';
import type { FavouriteDouble } from '#lib/engine/checkout.ts';

export interface Trainee {
	id: number;
	name: string;
	favouriteDouble: FavouriteDouble;
}

export interface SavedRun {
	id: string;
	player: Trainee;
	drill: Drill;
	darts: Dart[];
	/** The best result before this game, if there is one. */
	best: number | null;
	finishedAt: string | null;
}

export const now = () => new Date().toISOString();

const RUN = 'dartboard.training.run';
const PLAYER = 'dartboard.training.player';

export function read<T>(key: string): T | null {
	try {
		const text = localStorage.getItem(key);
		return text ? (JSON.parse(text) as T) : null;
	} catch {
		return null;
	}
}

export function write(key: string, value: unknown): void {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Storage full or blocked: it still works until the page is closed.
	}
}

export const savedRun = () => read<SavedRun>(RUN);
export const saveRun = (run: SavedRun | null) => write(RUN, run);
export const trainee = () => read<Trainee>(PLAYER);
export const saveTrainee = (player: Trainee) => write(PLAYER, player);
export const forgetTrainee = () => write(PLAYER, null);
