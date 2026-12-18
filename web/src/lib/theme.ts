/** Preference values match Django's admin (localStorage key `theme`), so both stay in sync. */
export type Preference = 'auto' | 'dark' | 'light';
/** The two looks: pub is the dark slate, day is the light one. */
export type Theme = 'pub' | 'day';

export const THEME_KEY = 'theme';
export const LEGACY_THEME_KEY = 'dartboard.theme';
export const DEFAULT_PREFERENCE: Preference = 'auto';
export const PREFERENCES: readonly Preference[] = ['auto', 'dark', 'light'];
export const SLATE: Record<Theme, string> = { pub: '#1b2420', day: '#f2f3ef' };
export const DARK_QUERY = '(prefers-color-scheme: dark)';

export function parsePreference(value: string | null | undefined): Preference {
	return value === 'dark' || value === 'light' || value === 'auto' ? value : DEFAULT_PREFERENCE;
}

/** The next choice in the quick switch: Auto, then Pub, then Day, then Auto again. */
export function nextPreference(pref: Preference): Preference {
	return PREFERENCES[(PREFERENCES.indexOf(pref) + 1) % PREFERENCES.length];
}

export function resolveTheme(pref: Preference, prefersDark: boolean): Theme {
	if (pref === 'auto') return prefersDark ? 'pub' : 'day';
	return pref === 'dark' ? 'pub' : 'day';
}

type ReadStorage = Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem' | 'removeItem'>>;

/** Reads the stored choice; a value left by the old Pub/Day toggle is converted once. */
export function loadPreference(storage: ReadStorage = localStorage): Preference {
	try {
		const current = storage.getItem(THEME_KEY);
		if (current !== null) return parsePreference(current);
		const legacy = storage.getItem(LEGACY_THEME_KEY);
		if (legacy === null) return DEFAULT_PREFERENCE;
		const migrated: Preference = legacy === 'day' ? 'light' : legacy === 'pub' ? 'dark' : 'auto';
		storage.setItem?.(THEME_KEY, migrated);
		storage.removeItem?.(LEGACY_THEME_KEY);
		return migrated;
	} catch {
		return DEFAULT_PREFERENCE;
	}
}

export function savePreference(
	pref: Preference,
	storage: Pick<Storage, 'setItem'> = localStorage
): void {
	try {
		storage.setItem(THEME_KEY, pref);
	} catch {
		// Private mode or full storage: the choice just will not persist.
	}
}

export function systemPrefersDark(win: Pick<Window, 'matchMedia'> = window): boolean {
	return win.matchMedia?.(DARK_QUERY).matches ?? false;
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
	root.dataset.theme = theme;
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SLATE[theme]);
}

/** Calls `onChange` when the device switches between light and dark. Returns an unsubscribe. */
export function watchSystem(
	onChange: (prefersDark: boolean) => void,
	win: Pick<Window, 'matchMedia'> = window
): () => void {
	const query = win.matchMedia?.(DARK_QUERY);
	if (!query) return () => {};
	const handler = (event: { matches: boolean }) => onChange(event.matches);
	if (query.addEventListener) {
		query.addEventListener('change', handler);
		return () => query.removeEventListener('change', handler);
	}
	// Safari 15 and older only know the deprecated pair.
	query.addListener(handler);
	return () => query.removeListener(handler);
}
