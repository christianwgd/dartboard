// Writes the full mark and the wordmark (pub + day) into static/brand.
// The wordmark's "o" is the mark itself; every other letter is drawn with the ring's
// 8-unit round-capped stroke and its 31-unit bowl radius, so the word reads as one piece.
// Run with `pnpm brand`, then `pnpm icons` if the mark changed.
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../static/brand');

const palettes = {
	pub: { ink: '#EDEBE4', flight: '#E2563B', steel: '#AEB8B2' },
	day: { ink: '#17201B', flight: '#C23B22', steel: '#5C6862' }
};

const R = 31; // ring centre-line radius; stroke is 8, so the outer diameter is 70
const SW = 8;
const K = Math.SQRT1_2;
const n = (v) => +v.toFixed(1);

/** The ring, the dart and the dot, centred on (cx, cy). */
function markParts(cx, cy, c) {
	const rad = Math.PI / 180;
	const at = (a) => `${n(cx + R * Math.cos(a * rad))} ${n(cy + R * Math.sin(a * rad))}`;
	// d runs along the dart towards the tail (up and right), m sideways.
	const P = (d, m) => `${n(cx + (d + m) * K)} ${n(cy + (m - d) * K)}`;
	return [
		`<path d="M${at(150)}A${R} ${R} 0 1 1 ${at(120)}" fill="none" stroke="${c.ink}" stroke-width="${SW}" stroke-linecap="round"/>`,
		`<path d="M${P(39, 0)} ${P(0, 0)}" fill="none" stroke="${c.steel}" stroke-width="2" stroke-linecap="round"/>`,
		`<path d="M${P(24, 0)} ${P(8, 0)}" fill="none" stroke="${c.steel}" stroke-width="4.5" stroke-linecap="round"/>`,
		`<path d="M${P(48, -5)} ${P(44.5, 0)} ${P(48, 5)} ${P(38, 1.4)} ${P(38, -1.4)}Z" fill="${c.flight}" stroke="${c.flight}" stroke-width="1" stroke-linejoin="round"/>`,
		`<circle cx="${cx}" cy="${cy}" r="3.5" fill="${c.flight}"/>`
	].join('\n  ');
}

// Letters on a baseline at y=73 (centre line), x-height top y=11, ascender y=-17.
const XT = 11;
const B = 73;
const T = -17;
const bowl = (x, dir) =>
	`M${x + R} ${XT}A${R} ${R} 0 1 ${dir} ${x + R} ${B}A${R} ${R} 0 1 ${dir} ${x + R} ${XT}Z`;
const letters = {
	D: { l: 0, r: 54, d: (x) => `M${x} -13V${B}M${x} -13H${x + 20}A34 43 0 0 1 ${x + 20} ${B}H${x}` },
	a: { l: 0, r: 62, d: (x) => `${bowl(x, 0)}M${x + 62} ${XT}V${B}` },
	r: { l: 0, r: 30, d: (x) => `M${x} ${XT}V${B}M${x} 42C${x} 22 ${x + 12} ${XT} ${x + 30} ${XT}` },
	t: { l: -11, r: 17, d: (x) => `M${x} -5V57Q${x} ${B} ${x + 17} ${B}M${x - 11} ${XT}H${x + 17}` },
	b: { l: 0, r: 62, d: (x) => `M${x} ${T}V${B}${bowl(x, 1)}` },
	d: { l: 0, r: 62, d: (x) => `M${x + 62} ${T}V${B}${bowl(x, 0)}` },
	o: { l: 0, r: 62 }
};

function wordmark(c) {
	const G = 14;
	const seq = [...'Dartboard'];
	let x = 0;
	let oX = 0;
	const paths = [];
	seq.forEach((ch, i) => {
		const g = letters[ch];
		if (i > 0) {
			const prev = seq[i - 1];
			let gap = G;
			if (prev === 'o' || ch === 'o') gap = G + 2;
			if (prev === 'r') gap = G - 4;
			if (ch === 't' && prev === 'r') gap = G - 2;
			if (prev === 'a' && ch === 'r') gap = G + 4;
			if (prev === 't' && ch === 'b') gap = G + 1;
			x += gap;
		}
		const origin = x - g.l;
		if (ch === 'o') oX = origin;
		else paths.push(g.d(origin));
		x += g.r - g.l;
	});
	const pad = 10;
	const width = x + 2 * pad;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -23 ${width} 104" role="img" aria-label="Dartboard">
  <g fill="none" stroke="${c.ink}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${pad} 0)"><path d="${paths.join('')}"/></g>
  <g transform="translate(${pad})">
  ${markParts(oX + R, 42, c)}
  </g>
</svg>
`;
}

const mark = (
	c
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="Dartboard">
  ${markParts(47, 47, c)}
</svg>
`;

for (const [name, c] of Object.entries(palettes)) {
	const suffix = name === 'day' ? '-day' : '';
	await writeFile(resolve(out, `mark${suffix}.svg`), mark(c));
	await writeFile(resolve(out, `wordmark${suffix}.svg`), wordmark(c));
}
