export type Theme = 'pub' | 'day';

export const THEME_KEY = 'dartboard.theme';
export const DEFAULT_THEME: Theme = 'pub';

export function parseTheme(value: string | null | undefined): Theme {
	return value === 'day' || value === 'pub' ? value : DEFAULT_THEME;
}

export function otherTheme(theme: Theme): Theme {
	return theme === 'pub' ? 'day' : 'pub';
}

export function loadTheme(storage: Pick<Storage, 'getItem'> = localStorage): Theme {
	try {
		return parseTheme(storage.getItem(THEME_KEY));
	} catch {
		return DEFAULT_THEME;
	}
}

export function saveTheme(theme: Theme, storage: Pick<Storage, 'setItem'> = localStorage): void {
	try {
		storage.setItem(THEME_KEY, theme);
	} catch {
		// Private mode or full storage: the theme just will not persist.
	}
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
	root.dataset.theme = theme;
	const meta = document.querySelector('meta[name="theme-color"]');
	meta?.setAttribute('content', theme === 'pub' ? '#1b2420' : '#f2f3ef');
}
