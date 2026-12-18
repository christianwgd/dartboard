import { describe, expect, it } from 'vitest';
import { applyTheme, loadTheme, otherTheme, parseTheme, saveTheme, THEME_KEY } from './theme';

describe('parseTheme', () => {
	it.each([
		['pub', 'pub'],
		['day', 'day'],
		['night', 'pub'],
		['', 'pub'],
		[null, 'pub'],
		[undefined, 'pub']
	] as const)('%s -> %s', (input, expected) => {
		expect(parseTheme(input)).toBe(expected);
	});
});

describe('otherTheme', () => {
	it('flips between pub and day', () => {
		expect(otherTheme('pub')).toBe('day');
		expect(otherTheme('day')).toBe('pub');
	});
});

describe('persistence', () => {
	it('round-trips through storage', () => {
		localStorage.clear();
		expect(loadTheme()).toBe('pub');
		saveTheme('day');
		expect(localStorage.getItem(THEME_KEY)).toBe('day');
		expect(loadTheme()).toBe('day');
	});

	it('falls back to pub when storage throws', () => {
		const broken = {
			getItem: () => {
				throw new Error('denied');
			}
		};
		expect(loadTheme(broken)).toBe('pub');
	});

	it('applies the theme to the root element', () => {
		applyTheme('day');
		expect(document.documentElement.dataset.theme).toBe('day');
	});
});
