import {
	applyTheme,
	loadPreference,
	nextPreference,
	resolveTheme,
	savePreference,
	systemPrefersDark,
	watchSystem,
	type Preference,
	type Theme
} from './theme.ts';

class ThemeState {
	preference = $state<Preference>('auto');
	prefersDark = $state(true);
	theme = $derived<Theme>(resolveTheme(this.preference, this.prefersDark));
	#stop: (() => void) | null = null;

	/** Starts following the stored choice and the device. Safe to call more than once. */
	start() {
		this.#stop?.();
		this.preference = loadPreference();
		this.prefersDark = systemPrefersDark();
		applyTheme(this.theme);
		this.#stop = watchSystem((dark) => {
			this.prefersDark = dark;
			applyTheme(this.theme);
		});
	}

	set(pref: Preference) {
		this.preference = pref;
		savePreference(pref);
		applyTheme(this.theme);
	}

	cycle() {
		this.set(nextPreference(this.preference));
	}
}

export const themeState = new ThemeState();
