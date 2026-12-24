// Stands in for the server in the public demo. Everything there is to read comes from a file with real
// answers of the API (written by `manage.py export_demo`); matches started by the visitor are kept in
// memory on top of it, so a reload starts afresh. It is only part of the demo build.
import type { Achievement, Award } from '#lib/achievements.ts';
import type { MatchDetail, MatchSummary, TurnBody } from '#lib/api/matches.ts';
import { progress, variantOf, type Drill } from '#lib/engine/training.ts';
import type { Player } from '#lib/session.svelte.ts';
import type { Result } from '#lib/training/outbox.svelte.ts';
import type { Session, Training } from '#lib/training/view.ts';
import { DemoMatch } from './match.ts';
import { Medals } from './medals.ts';

export interface Snapshot {
	/** When the answers were written. */
	at: string;
	answers: Record<string, unknown>;
}

interface NewMatch extends Pick<MatchSummary, 'mode' | 'config'> {
	playerIds: number[];
	leagueId: number | null;
}

const NOT_HERE = 'This does not work in the demo.';
const PREFIX = '/api/v1';
const TIME = /"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))"/g;

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

/** Moves every date by whole days, so the sample matches always look recent. */
export function freshen(text: string, now: number): Snapshot {
	const { at } = JSON.parse(text) as Snapshot;
	const day = 24 * 3600_000;
	const shift = Math.max(0, Math.floor((now - Date.parse(at)) / day)) * day;
	return JSON.parse(
		text.replace(TIME, (_, time: string) => `"${new Date(Date.parse(time) + shift).toISOString()}"`)
	) as Snapshot;
}

export class DemoBackend {
	#answers: Record<string, unknown>;
	#players: Player[];
	#computers: Player[];
	#matches = new Map<number, DemoMatch>();
	#deleted = new Set<number>();
	/** Training games of this visit, and null for deleted ones. */
	#training = new Map<string, (Session & { playerId: number }) | null>();
	#nextMatch: number;
	#nextPlayer: number;
	#medals: Medals;

	constructor(snapshot: Snapshot) {
		this.#answers = snapshot.answers;
		this.#players = [...this.#read<Player[]>('/players')];
		this.#computers = [...this.#read<Player[]>('/computers')];
		this.#nextMatch = 1 + Math.max(0, ...this.#samples().map((m) => Number(m.id)));
		this.#nextPlayer = 1 + Math.max(...[...this.#players, ...this.#computers].map((p) => p.id));
		this.#medals = new Medals((id) =>
			this.#read<Achievement[]>(this.#known(id, '/achievements/players/'))
		);
	}

	#read<T>(path: string): T {
		return this.#answers[path] as T;
	}

	#samples(): MatchSummary[] {
		return this.#read<MatchSummary[]>('/matches?limit=100');
	}

	/** The path of a player's sample answer; whoever has none is answered like a player without matches. */
	#known(id: number, before: string, after = ''): string {
		const path = `${before}${id}${after}`;
		return path in this.#answers ? path : `${before}${this.#computers[0].id}${after}`;
	}

	async handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname.slice(url.pathname.indexOf(PREFIX) + PREFIX.length);
		const body = ['POST', 'PUT'].includes(request.method) ? await request.text() : '';
		return this.answer(request.method, path, url.searchParams, body ? JSON.parse(body) : null);
	}

	answer(method: string, path: string, query: URLSearchParams, body: unknown): Response {
		const get = method === 'GET';
		const post = method === 'POST';
		const [area, id, what, last] = path.slice(1).split('/');
		if (path === '/auth/login' || path === '/me') {
			return get || post ? json(this.#read('/me')) : json({ detail: NOT_HERE }, 400);
		}
		if (area === 'auth') return json({ csrfToken: '' });
		if (path === '/players' && get) return json(this.#players);
		if (path === '/players' && post) return this.#addPlayer(body as Record<string, string>);
		if (path === '/computers' && get) return json(this.#computers);
		if (path === '/computers' && post) return this.#computer((body as { average: number }).average);
		if (path === '/leagues' && get) return json(this.#read('/leagues'));
		if (path === '/achievements/latest') return this.#latest(Number(query.get('limit') ?? 6));
		if (area === 'achievements')
			return json(this.#medals.of(Number(last ?? what), this.#finished()));
		if (area === 'stats') return this.#stats(path, query);
		if (area === 'training') {
			if (get) return this.#trainingOf(Number(what));
			return this.#keepTraining(what, body as Result | null);
		}
		if (path === '/matches' && get) return this.#list(query);
		if (path === '/matches' && post) return this.#create(body as NewMatch);
		if (area === 'matches') return this.#match(method, Number(id), what, body);
		if (get && path in this.#answers) return json(this.#answers[path]);
		return json({ detail: NOT_HERE }, 400);
	}

	#person(displayName: string, more: Partial<Player>): Player {
		return {
			id: this.#nextPlayer++,
			nickname: displayName,
			displayName,
			avatarUrl: null,
			isActive: true,
			favouriteDouble: null,
			computerAverage: null,
			...more
		};
	}

	#addPlayer(body: Record<string, string>): Response {
		const name = body.nickname?.trim() || body.firstName?.trim();
		if (!name) return json({ detail: 'Please give a first name.' }, 400);
		const player = this.#person(name, {});
		this.#players = [...this.#players, player];
		return json(player, 201);
	}

	#computer(average: number): Response {
		let computer = this.#computers.find((p) => p.computerAverage === average);
		if (!computer) {
			computer = this.#person(`Computer ${average}`, { computerAverage: average });
			this.#computers = [...this.#computers, computer];
		}
		return json(computer);
	}

	#finished(): DemoMatch[] {
		return [...this.#matches.values()].filter((m) => m.out.status === 'done');
	}

	#latest(limit: number): Response {
		const mine = this.#finished().flatMap((m) =>
			this.#medals.awards(m, this.#finished()).slice(0, 1)
		);
		return json(
			[...mine.reverse(), ...this.#read<Award[]>('/achievements/latest?limit=20')].slice(0, limit)
		);
	}

	/** The sample answers; a period is not cut out of them. */
	#stats(path: string, query: URLSearchParams): Response {
		if (path === '/stats/head-to-head') return this.#versus(query);
		const [, , , id, what] = path.split('/');
		const parts = [query.get('leagueId') ? `leagueId=${query.get('leagueId')}` : ''];
		if (what === 'trend') parts.push(`metric=${query.get('metric')}`, 'bucket=match');
		if (what === 'hits') parts.push(`mode=${query.get('mode') ?? 'x01'}`);
		const after = `${what ? `/${what}` : ''}?${parts.join('&')}`;
		const answer = this.#read<object>(this.#known(Number(id), '/stats/players/', after));
		if (!answer) return json({ detail: NOT_HERE }, 404);
		return json('playerId' in answer ? { ...answer, playerId: Number(id) } : answer);
	}

	#versus(query: URLSearchParams): Response {
		const [a, b, mode] = ['a', 'b', 'mode'].map((key) => query.get(key) ?? 'x01');
		const known = this.#answers[`/stats/head-to-head?a=${a}&b=${b}&mode=${mode}`];
		if (known) return json(known);
		const [one, two] = this.#computers;
		const none = this.#read<{ a: object; b: object }>(
			`/stats/head-to-head?a=${one.id}&b=${two.id}&mode=${mode}`
		);
		return json({
			...none,
			a: { ...none.a, playerId: Number(a) },
			b: { ...none.b, playerId: Number(b) }
		});
	}

	#trainingOf(playerId: number): Response {
		const sample = this.#read<Training>(this.#known(playerId, '/training/players/'));
		const mine = [...this.#training.values()].filter((s) => s?.playerId === playerId);
		const others = sample.sessions.filter((s) => !this.#training.has(s.id));
		const sessions = [...(mine as Session[]), ...others].sort(
			(a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt)
		);
		return json({ ...sample, playerId, sessions });
	}

	#keepTraining(id: string, result: Result | null): Response {
		if (!result) {
			this.#training.set(id, null);
			return new Response(null, { status: 204 });
		}
		const drill = { ...result, name: result.drill } as unknown as Drill;
		const { score, hits, thrown } = progress(drill, result.darts);
		const session = {
			id,
			playerId: result.playerId,
			drill: result.drill,
			variant: variantOf(drill),
			score,
			hits,
			darts: thrown,
			finishedAt: result.finishedAt,
			canDelete: true
		};
		this.#training.set(id, session);
		return json(session);
	}

	#list(query: URLSearchParams): Response {
		const mine = [...this.#matches.values()].reverse().map((m) => m.summary());
		const player = Number(query.get('playerId'));
		const league = Number(query.get('leagueId'));
		const status = query.get('status');
		const before = query.get('before');
		const list = [
			...mine,
			...this.#samples().filter((m) => !this.#deleted.has(Number(m.id)))
		].filter(
			(m) =>
				(!status || m.status === status) &&
				(!player || m.players.some((p) => p.playerId === player)) &&
				(!league || m.league?.id === league) &&
				(!before || Date.parse(m.createdAt) < Date.parse(before))
		);
		return json(list.slice(0, Number(query.get('limit') ?? 20)));
	}

	#create({ mode, config, playerIds, leagueId }: NewMatch): Response {
		const all = [...this.#players, ...this.#computers];
		const league = this.#read<{ id: number; name: string }[]>('/leagues').find(
			(l) => l.id === leagueId
		);
		const match = new DemoMatch({
			id: this.#nextMatch++,
			mode,
			config,
			league: league ? { id: league.id, name: league.name } : null,
			createdById: this.#read<{ id: number }>('/me').id,
			players: playerIds.map((id) => all.find((p) => p.id === id)!)
		});
		this.#matches.set(Number(match.out.id), match);
		return json(match.out, 201);
	}

	#match(method: string, id: number, what: string | undefined, body: unknown): Response {
		const match = this.#matches.get(id);
		const sample = this.#deleted.has(id) ? undefined : this.#read<MatchDetail>(`/matches/${id}`);
		const out = match?.out ?? sample;
		if (!out) return json({ detail: 'Not Found' }, 404);
		if (what === 'achievements') {
			return json(
				match
					? this.#medals.awards(match, this.#finished())
					: this.#read(`/matches/${id}/achievements`)
			);
		}
		if (method === 'GET' && !what) return json(out);
		if (method === 'DELETE' && !what) {
			this.#matches.delete(id);
			this.#deleted.add(id);
			return new Response(null, { status: 204 });
		}
		if (what === 'watch-link' || !match) return json({ detail: NOT_HERE }, 400);
		if (what === 'abort') match.abort();
		else if (method === 'DELETE') match.undo();
		else if (!match.record(body as TurnBody)) {
			return json({ detail: 'It is not that turn.', match: match.out }, 409);
		}
		return json(match.out);
	}
}

/** What earlier visits left on this device belongs to matches that are gone. */
function forgetEarlierVisits() {
	try {
		for (const key of Object.keys(localStorage)) {
			if (/^dartboard\.(match|outbox|pending|setup|mode|training)\./.test(key))
				localStorage.removeItem(key);
		}
	} catch {
		// Storage blocked: then nothing was left behind either.
	}
}

let backend: Promise<DemoBackend> | undefined;

/** Answers a request of the app. `file` is the address of the sample data. */
export async function answer(request: Request, file: string): Promise<Response> {
	backend ??= (async () => {
		forgetEarlierVisits();
		const response = await fetch(file);
		return new DemoBackend(freshen(await response.text(), Date.now()));
	})();
	return (await backend).handle(request);
}
