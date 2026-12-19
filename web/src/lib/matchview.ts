import type { MatchSummary } from '#lib/api/matches.ts';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec'
];

function startOfDay(d: Date): number {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Today", "Yesterday", a weekday within the last week, otherwise "12 Dec" (with the year if older). */
export function plainDate(iso: string, now: Date = new Date()): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';
	const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
	if (days <= 0) return 'Today';
	if (days === 1) return 'Yesterday';
	if (days < 7) return WEEKDAYS[date.getDay()];
	const text = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
	return date.getFullYear() === now.getFullYear() ? text : `${text} ${date.getFullYear()}`;
}

export interface Line {
	playerId: number;
	name: string;
	score: number;
	won: boolean;
}

/** One line per player in seat order. Score is sets when the match is played in sets, else legs. */
export function lines(match: MatchSummary): Line[] {
	const bySets = match.config.setsToWin !== null;
	return match.players.map((p) => ({
		playerId: p.playerId,
		name: p.displayName,
		score: bySets ? p.setsWon : p.legsWon,
		won: match.winnerPlayerId === p.playerId
	}));
}

/** "First to 2 legs", "First to 3 sets". */
export function target(match: MatchSummary): string {
	const { setsToWin, legsToWin } = match.config;
	if (setsToWin !== null) return `First to ${setsToWin} ${setsToWin === 1 ? 'set' : 'sets'}`;
	return `First to ${legsToWin} ${legsToWin === 1 ? 'leg' : 'legs'}`;
}

/** The rules in one line: "501, double out, first to 2 legs, Tuesday league". */
export function rules(match: MatchSummary): string {
	const c = match.config;
	const parts = [`${c.start}`];
	if (c.inRule === 'double') parts.push('double in');
	parts.push(`${c.outRule} out`);
	const legs = `${c.legsToWin} ${c.legsToWin === 1 ? 'leg' : 'legs'}`;
	parts.push(
		c.setsToWin === null
			? `first to ${legs}`
			: `first to ${c.setsToWin} ${c.setsToWin === 1 ? 'set' : 'sets'}, ${legs} each`
	);
	if (match.league) parts.push(match.league.name);
	return parts.join(', ');
}
