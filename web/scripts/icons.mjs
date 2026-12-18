// Builds every raster icon from the SVG marks in static/brand.
// Run with `pnpm icons` after editing mark.svg or mark-small.svg, then commit the output.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(web, '..');
const brand = resolve(web, 'static/brand');
const icons = resolve(web, 'static/icons');
const oldFavicons = resolve(root, 'dartboard/static/favicon');
const SLATE = '#1B2420';

const full = await readFile(resolve(brand, 'mark.svg'));
const small = await readFile(resolve(brand, 'mark-small.svg'));

/**
 * Full-bleed slate square with the mark centred on it. `scale` is the share of the
 * edge the mark's 96-unit box takes up; the maskable icon keeps the dart's flight
 * inside the 80% safe circle.
 */
async function icon(size, svg, scale) {
	const inner = Math.round(size * scale);
	const mark = await sharp(svg, { density: Math.max(72, (inner / 96) * 72 * 4) })
		.resize(inner, inner)
		.png()
		.toBuffer();
	const offset = Math.round((size - inner) / 2);
	return sharp({ create: { width: size, height: size, channels: 3, background: SLATE } })
		.composite([{ input: mark, left: offset, top: offset }])
		.png({ compressionLevel: 9 })
		.toBuffer();
}

/** An .ico that embeds PNG frames (supported by every browser that still asks for one). */
function ico(frames) {
	const head = Buffer.alloc(6 + frames.length * 16);
	head.writeUInt16LE(1, 2);
	head.writeUInt16LE(frames.length, 4);
	let offset = head.length;
	frames.forEach(({ size, data }, i) => {
		const at = 6 + i * 16;
		head[at] = size;
		head[at + 1] = size;
		head.writeUInt16LE(1, at + 4);
		head.writeUInt16LE(32, at + 6);
		head.writeUInt32LE(data.length, at + 8);
		head.writeUInt32LE(offset, at + 12);
		offset += data.length;
	});
	return Buffer.concat([head, ...frames.map((f) => f.data)]);
}

const out = new Map();
const put = (dir, name, data) => out.set(resolve(dir, name), data);

const apple = await icon(180, full, 0.86);
const i192 = await icon(192, full, 0.86);
const i512 = await icon(512, full, 0.86);
const maskable = await icon(512, full, 0.64);
const f16 = await icon(16, small, 0.9);
const f32 = await icon(32, small, 0.9);
const faviconIco = ico([
	{ size: 16, data: f16 },
	{ size: 32, data: f32 }
]);

put(icons, 'apple-touch-icon.png', apple);
put(icons, 'icon-192.png', i192);
put(icons, 'icon-512.png', i512);
put(icons, 'icon-maskable-512.png', maskable);
put(icons, 'favicon-32.png', f32);
put(icons, 'favicon.ico', faviconIco);

// Old Django UI and the docs site use the same artwork.
put(oldFavicons, 'apple-touch-icon.png', apple);
put(oldFavicons, 'android-chrome-192x192.png', i192);
put(oldFavicons, 'android-chrome-512x512.png', i512);
put(oldFavicons, 'favicon-32x32.png', f32);
put(oldFavicons, 'favicon-16x16.png', f16);
put(oldFavicons, 'favicon.ico', faviconIco);
put(resolve(root, 'docs/assets'), 'favicon.png', f32);

for (const [file, data] of out) {
	await mkdir(dirname(file), { recursive: true });
	await writeFile(file, data);
	console.log(file.replace(root + '/', ''));
}
