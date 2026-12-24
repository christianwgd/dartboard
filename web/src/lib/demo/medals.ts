import type { Achievement, Award } from '#lib/achievements.ts';
import type { DemoMatch } from './match.ts';

/**
 * Hands out medals for matches of the demo. The rules live in games/achievements.py; here are only those
 * that follow from the totals of a match, on top of what the sample players already have.
 */
export class Medals {
	#base: (playerId: number) => Achievement[];

	constructor(base: (playerId: number) => Achievement[]) {
		this.#base = base;
	}

	/** A player's achievements after these finished matches. */
	of(playerId: number, matches: readonly DemoMatch[]): Achievement[] {
		return this.#career(playerId, matches).list;
	}

	/** What `match` gave its players, the hardest to get first. */
	awards(match: DemoMatch, matches: readonly DemoMatch[]): Award[] {
		if (!matches.includes(match)) return [];
		return match.out.players
			.filter((p) => !p.computerAverage)
			.flatMap((p) => this.#career(p.playerId, matches).awards)
			.filter((a) => a.matchId === match.out.id)
			.sort((a, b) => a.holders - b.holders || b.level - a.level);
	}

	#career(playerId: number, matches: readonly DemoMatch[]) {
		let list = this.#base(playerId);
		const awards: Award[] = [];
		for (const match of matches) {
			const player = match.out.players.find((p) => p.playerId === playerId);
			if (!player) continue;
			const facts = factsOf(match, player.seat);
			list = list.map((a) => {
				const fact = facts[a.key];
				if (!fact) return a;
				const value = combine(a, fact);
				const level = a.goals.filter((g) => (a.kind === 'least' ? value <= g : value >= g)).length;
				if (level <= a.level) return { ...a, value };
				const at = match.out.finishedAt!;
				const holders = [
					...a.holders.filter((h) => h.playerId !== playerId),
					{ playerId, level }
				].sort((x, y) => y.level - x.level || x.playerId - y.playerId);
				awards.push({
					playerId,
					displayName: player.displayName,
					avatarUrl: player.avatarUrl,
					key: a.key,
					name: a.name,
					glyph: a.glyph,
					group: a.group,
					text: a.texts[level - 1],
					level,
					levels: a.goals.length,
					holders: holders.length,
					at,
					matchId: Number(match.out.id)
				});
				const earned = [...a.earned, ...Array<string>(level - a.level).fill(at)];
				return { ...a, value, level, earned, holders, matchId: Number(match.out.id) };
			});
		}
		return { list, awards };
	}
}

function combine(a: Achievement, fact: number): number {
	const value = a.value ?? null;
	if (value === null) return fact;
	if (a.kind === 'count') return value + fact;
	return a.kind === 'least' ? Math.min(value, fact) : Math.max(value, fact);
}

/** What a player did in a match, by achievement; 0 or null where there is nothing. */
function factsOf(match: DemoMatch, seat: number): Record<string, number | null> {
	const { mode, config, players, legs, winnerPlayerId } = match.out;
	const stats = match.stats()[seat];
	const turns = legs.flatMap((leg) => leg.turns).filter((t) => t.seat === seat);
	const people = players.filter((p) => !p.computerAverage);
	const won = people.length > 1 && winnerPlayerId === players[seat].playerId;
	const facts: Record<string, number | null> = {
		matches: 1,
		darts: stats.darts,
		wins: won ? 1 : 0,
		crowd: won && people.length >= 4 ? 1 : 0
	};
	if (mode === 'x01') {
		const over = (least: number) => turns.filter((t) => !t.isBust && t.total >= least).length;
		const five01 = 'start' in config && config.start === 501;
		Object.assign(facts, {
			ton: over(100),
			big: over(140),
			max: over(180),
			average: stats.average,
			checkout: stats.bestCheckout,
			leg: five01 ? stats.bestLeg : null
		});
	} else if (mode === 'cricket') facts.marksman = stats.average;
	return facts;
}
