// Keeps a copy of the app on the device, so it opens without a connection. It never stores answers
// of the API: matches and scores are kept by the app itself (scoring/saved.ts, scoring/outbox.ts).
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { cacheName, openPage, outdated, planFor } from './shell.ts';

const base = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const page = `${base}/`;
const name = cacheName(version);

const full = (path: string) => `${base}/${path.replace(/^\//, '')}`;
const built = immutable.map((file) => full(file.path));
const statics = assets.map((file) => full(file.path));
const app = { origin: self.location.origin, base, files: new Set([...built, ...statics]) };

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(name);
			// Names of built files change with their content; the others must not come from an old cache.
			await cache.addAll([
				...built,
				...[page, ...statics].map((path) => new Request(path, { cache: 'reload' }))
			]);
			// Open pages keep working: their files stay stored, see `outdated`.
			await self.skipWaiting();
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const old = outdated(await caches.keys(), name);
			await Promise.all(old.map((key) => caches.delete(key)));
			await self.clients.claim();
		})()
	);
});

async function file(request: Request): Promise<Response> {
	const current = await caches.open(name);
	return (
		(await current.match(request, { ignoreVary: true })) ??
		(await caches.match(request, { ignoreVary: true })) ??
		fetch(request)
	);
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const { method, mode, url } = request;
	const plan = planFor({ method, mode, url, ranged: request.headers.has('range') }, app);
	if (plan === 'file') event.respondWith(file(request));
	else if (plan === 'page') {
		event.respondWith(
			openPage(
				() => fetch(request),
				async () => (await caches.open(name)).match(page, { ignoreVary: true })
			)
		);
	}
});
