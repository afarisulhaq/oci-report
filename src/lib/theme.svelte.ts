import { browser } from '$app/environment';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';

let preference = $state<ThemePreference>('system');
let systemTheme = $state<ResolvedTheme>('light');
let initialized = false;

function readStored(): ThemePreference {
	if (!browser) return 'system';
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (raw === 'light' || raw === 'dark') return raw;
	} catch {
		// Storage access may be blocked; fall back to in-memory preference.
	}
	return 'system';
}

function applyMeta(pref: ThemePreference) {
	if (!browser) return;
	const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
	if (meta) {
		meta.content = pref === 'system' ? 'light dark' : pref;
	}
}

export function initTheme() {
	if (!browser || initialized) return;
	initialized = true;

	const mq = window.matchMedia('(prefers-color-scheme: dark)');
	systemTheme = mq.matches ? 'dark' : 'light';
	preference = readStored();
	applyMeta(preference);

	mq.addEventListener('change', (e) => {
		systemTheme = e.matches ? 'dark' : 'light';
	});

	window.addEventListener('storage', (e) => {
		if (e.key !== STORAGE_KEY) return;
		preference = readStored();
		applyMeta(preference);
	});
}

export function getThemePreference(): ThemePreference {
	return preference;
}

export function getSystemTheme(): ResolvedTheme {
	return systemTheme;
}

export function getResolvedTheme(): ResolvedTheme {
	return preference === 'system' ? systemTheme : preference;
}

export function setThemePreference(next: ThemePreference) {
	preference = next;
	applyMeta(next);
	if (!browser) return;
	try {
		if (next === 'system') {
			localStorage.removeItem(STORAGE_KEY);
		} else {
			localStorage.setItem(STORAGE_KEY, next);
		}
	} catch {
		// Apply in-memory even if persistence is unavailable.
	}
}

/**
 * Two-state chrome toggle: flips the currently rendered scheme.
 * If the target matches the current OS preference, removes the override
 * so the site returns to following system preference.
 */
export function toggleTheme() {
	const current = getResolvedTheme();
	const target: ResolvedTheme = current === 'dark' ? 'light' : 'dark';
	if (target === systemTheme) {
		setThemePreference('system');
	} else {
		setThemePreference(target);
	}
}
