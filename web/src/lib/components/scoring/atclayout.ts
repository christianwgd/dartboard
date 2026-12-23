/** Fits the players of Around the Clock into the room there is, with the biggest numbers possible. */

export interface AtcLayout {
	cols: number;
	rows: number;
	/** The number stands beside the name instead of below it. */
	flat: boolean;
	/** Size of the small text; names, gaps and the progress follow it. */
	unit: number;
	figure: number;
	/** Lines for legs and hit rate; 0 leaves them out. */
	lines: number;
}

/** Two digits are this many times as wide as they are high. */
const WIDE = 1.25;

const between = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value));

function flat(w: number, h: number) {
	const unit = between(10, Math.min(h / 6.2, w / 20), 26);
	const inner = h - unit * 1.1 - Math.max(5, unit * 0.55) - unit * 0.3;
	const text = (inner - unit * 1.8) / (unit * 1.6);
	return {
		flat: true,
		unit,
		figure: Math.min(inner, (w * 0.4) / WIDE),
		lines: text >= 2 ? 2 : text >= 1 ? 1 : 0
	};
}

function tall(w: number, h: number) {
	const unit = between(10, Math.min(h / 12, w / 13), 34);
	const used = unit * 1.1 + unit * 1.8 + unit * 1.6 + Math.max(5, unit * 0.55) + unit * 0.3;
	const figure = Math.min(h - used, (w - unit * 2) / WIDE, 420);
	return { flat: false, unit, figure, lines: h - used - figure >= unit * 1.6 ? 2 : 1 };
}

export function atcLayout(w: number, h: number, seats: number): AtcLayout {
	let best: AtcLayout = { cols: 1, rows: seats, flat: true, unit: 10, figure: 0, lines: 0 };
	for (let cols = 1; cols <= Math.min(seats, 4); cols++) {
		const rows = Math.ceil(seats / cols);
		for (const fit of [flat(w / cols, h / rows), tall(w / cols, h / rows)]) {
			if (fit.figure > best.figure) best = { cols, rows, ...fit };
		}
	}
	return { ...best, figure: Math.max(16, best.figure) };
}
