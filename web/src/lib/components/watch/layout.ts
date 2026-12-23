/** Shares the watch page between the players' panels and the dartboard. */

export interface Layout {
	cols: number;
	rows: number;
	/** Side of the square the board stands in; 0 when there is no room for it. */
	board: number;
	unit: number;
	figure: number;
	/** Narrow panels: the line under the score moves closer together. */
	tight: boolean;
	/** Room to list the darts of the last turn next to its total. */
	details: boolean;
}

const MIN_BOARD = 180;

/** The grid that gives the biggest figures in `w` by `h`. `digits` is the length of the start score. */
function panels(w: number, h: number, seats: number, digits: number) {
	let best = {
		cols: 1,
		rows: seats,
		unit: 0,
		figure: 0,
		tight: false,
		details: false,
		fits: false
	};
	for (let cols = 1; cols <= Math.min(seats, 4); cols++) {
		const rows = Math.ceil(seats / cols);
		const panelW = w / cols;
		const panelH = h / rows;
		const unit = Math.max(11, Math.min(40, panelW / 17, panelH / 9));
		const room = Math.min((panelW - unit * 2) / (digits * 0.62), panelH - unit * 5.2);
		const figure = Math.max(24, Math.min(440, room));
		if (figure > best.figure) {
			best = {
				cols,
				rows,
				unit,
				figure,
				tight: panelW < unit * 21,
				details: panelW >= unit * 21,
				fits: room >= 30 && panelW >= 150
			};
		}
	}
	return best;
}

/** `w` and `h` are the space between the top bar and the band with the darts. */
export function layout(
	w: number,
	h: number,
	seats: number,
	digits: number,
	wantBoard: boolean
): Layout {
	const plain = panels(w, h, seats, digits);
	const wide = w > h;
	if (wantBoard) {
		// Scores come first: the board shrinks before they get small, and goes when that is not enough.
		const most = wide ? Math.min(h, w * 0.5) : Math.min(w, h * 0.52);
		for (let board = most; board >= Math.max(MIN_BOARD, most * 0.6); board *= 0.92) {
			const rest = wide ? panels(w - board, h, seats, digits) : panels(w, h - board, seats, digits);
			if (rest.fits && rest.figure >= plain.figure * 0.45) {
				return { ...rest, board: Math.floor(board) };
			}
		}
	}
	return { ...plain, board: 0 };
}
