import { describe, expect, it, vi } from 'vitest';
import {
	applyTheme,
	LEGACY_THEME_KEY,
	loadPreference,
	nextPreference,
	parsePreference,
	resolveTheme,
	savePreference,
	systemPrefersDark,
	THEME_KEY,
	watchSystem
} from './theme';

describe('parsePreference', () => {
	it.each([
		['auto', 'auto'],
		['dark', 'dark'],
		['light', 'light'],
		['pub', 'auto'],
		['', 'auto'],
		[null, 'auto'],
		[undefined, 'auto']
	] as const)('%s -> %s', (input, expected) => {
		expect(parsePreference(input)).toBe(expected);
	});
});

describe('nextPreference', () => {
	it.each([
		['auto', 'dark'],
		['dark', 'light'],
		['light', 'auto']
	] as const)('%s -> %s', (from, to) => {
		expect(nextPreference(from)).toBe(to);
	});
});

describe('resolveTheme', () => {
	it.each([
		['auto', true, 'pub'],
		['auto', false, 'day'],
		['dark', false, 'pub'],
		['light', true, 'day']
	] as const)('%s with prefersDark=%s -> %s', (pref, dark, expected) => {
		expect(resolveTheme(pref, dark)).toBe(expected);
	});
});

function fakeWindow(matches: boolean, legacy = false) {
	const listeners: ((e: { matches: boolean }) => void)[] = [];
	const query = legacy
		? {
				matches,
				addListener: (fn: (e: { matches: boolean }) => void) => listeners.push(fn),
				removeListener: vi.fn()
			}
		: {
				matches,
				addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
				removeEventListener: vi.fn()
			};
	return { win: { matchMedia: () => query } as unknown as Window, listeners, query };
}

describe('system colour scheme', () => {
	it('reads the current setting', () => {
		expect(systemPrefersDark(fakeWindow(true).win)).toBe(true);
		expect(systemPrefersDark(fakeWindow(false).win)).toBe(false);
	});

	it.each([false, true])('reports live changes (legacy listeners: %s)', (legacy) => {
		const { win, listeners } = fakeWindow(false, legacy);
		const seen: boolean[] = [];
		const stop = watchSystem((dark) => seen.push(dark), win);
		listeners[0]({ matches: true });
		expect(seen).toEqual([true]);
		stop();
	});
});

describe('storage', () => {
	it('round-trips and defaults to auto', () => {
		localStorage.clear();
		expect(loadPreference()).toBe('auto');
		savePreference('light');
		expect(localStorage.getItem(THEME_KEY)).toBe('light');
		expect(loadPreference()).toBe('light');
	});

	it.each([
		['day', 'light'],
		['pub', 'dark']
	] as const)('migrates the old value %s to %s', (old, expected) => {
		localStorage.clear();
		localStorage.setItem(LEGACY_THEME_KEY, old);
		expect(loadPreference()).toBe(expected);
		expect(localStorage.getItem(THEME_KEY)).toBe(expected);
		expect(localStorage.getItem(LEGACY_THEME_KEY)).toBeNull();
	});

	it('prefers the new key over the old one', () => {
		localStorage.clear();
		localStorage.setItem(THEME_KEY, 'dark');
		localStorage.setItem(LEGACY_THEME_KEY, 'day');
		expect(loadPreference()).toBe('dark');
	});

	it('falls back to auto when storage throws', () => {
		const broken = {
			getItem: () => {
				throw new Error('denied');
			}
		};
		expect(loadPreference(broken)).toBe('auto');
	});
});

describe('applyTheme', () => {
	it('sets the root attribute and the theme-color meta', () => {
		document.head.innerHTML = '<meta name="theme-color" content="#000">';
		applyTheme('day');
		expect(document.documentElement.dataset.theme).toBe('day');
		expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
			'#f2f3ef'
		);
		applyTheme('pub');
		expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
			'#1b2420'
		);
	});
});
