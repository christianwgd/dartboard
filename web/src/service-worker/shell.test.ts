import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheName, openPage, outdated, planFor } from './shell.ts';

const app = {
	origin: 'https://darts.test',
	base: '/app',
	files: new Set(['/app/icons/icon-192.png', '/app/_app/immutable/entry/start.a1.js'])
};
const plan = (path: string, more: Partial<Parameters<typeof planFor>[0]> = {}) =>
	planFor(
		{ method: 'GET', mode: 'cors', url: new URL(path, app.origin).href, ranged: false, ...more },
		app
	);

describe('planFor', () => {
	it('answers pages and files of the app', () => {
		expect(plan('/app/', { mode: 'navigate' })).toBe('page');
		expect(plan('/app/match/12?x=1', { mode: 'navigate' })).toBe('page');
		expect(plan('/app/icons/icon-192.png')).toBe('file');
		expect(plan('/app/_app/immutable/nodes/old.js')).toBe('file');
	});

	it('leaves the API, the admin and everything else to the server', () => {
		expect(plan('/api/v1/me')).toBe('network');
		expect(plan('/admin/', { mode: 'navigate' })).toBe('network');
		expect(plan('/application', { mode: 'navigate' })).toBe('network');
		expect(plan('/app/_app/version.json')).toBe('network');
		expect(plan('https://other.test/app/', { mode: 'navigate' })).toBe('network');
		expect(plan('/app/', { mode: 'navigate', method: 'POST' })).toBe('network');
		expect(plan('/app/icons/icon-192.png', { ranged: true })).toBe('network');
	});
});

describe('openPage', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());
	const text = (body: string, status = 200) => new Response(body, { status });
	const stored = async () => text('stored');
	const open = async (load: () => Promise<Response>, copy: () => Promise<Response | undefined>) => {
		const opened = openPage(load, copy);
		await vi.advanceTimersByTimeAsync(20_000);
		return opened;
	};
	const after = (ms: number, response: Response) => () =>
		new Promise<Response>((resolve) => setTimeout(() => resolve(response), ms));

	it('prefers the server', async () => {
		expect(await (await open(after(300, text('new')), stored)).text()).toBe('new');
	});

	it('uses the copy without a connection, with a slow server and while it restarts', async () => {
		const down = () => Promise.reject(new TypeError('offline'));
		expect(await (await open(down, stored)).text()).toBe('stored');
		expect(await (await open(after(9000, text('new')), stored)).text()).toBe('stored');
		expect(await (await open(async () => text('bad', 502), stored)).text()).toBe('stored');
	});

	it('keeps other answers, such as an error of the app itself', async () => {
		expect((await open(async () => text('no', 500), stored)).status).toBe(500);
	});

	it('without a copy it waits for the server', async () => {
		const none = async () => undefined;
		expect(await (await open(after(9000, text('new')), none)).text()).toBe('new');
		expect((await open(async () => text('bad', 502), none)).status).toBe(502);
	});
});

describe('outdated', () => {
	it('keeps the current version, the one before it and what is not ours', () => {
		const [a, b, c] = ['1', '2', '3'].map(cacheName);
		expect(outdated([a, 'other', b, c], c)).toEqual([a]);
		expect(outdated([b, c], c)).toEqual([]);
		expect(outdated([c], c)).toEqual([]);
	});
});
