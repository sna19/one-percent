import { NAV_ITEMS, tabOf } from './nav.svelte.js';

/**
 * Owner 28.12.2026: «хочу сохранить ссылки на каждый экран, чтобы одним нажатием открывать нужный … открылся всегда
 * первый экран». iOS opens a Home Screen icon at the manifest's start_url, and it was «/» for every icon. Now the page
 * links the manifest with the screen it shows (`?start=/food`), so «На экран Домой» on any screen saves that screen,
 * named by its section. Only a path of this app is taken; anything else falls back to «/».
 */
export function startOf(raw: string | null | undefined): string {
	if (!raw || raw.length > 300 || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
	try {
		const u = new URL(raw, 'http://app.invalid');
		if (u.origin !== 'http://app.invalid') return '/';
		return u.pathname + u.search;
	} catch {
		return '/';
	}
}

/** the section's name as the icon's default label: «Питание», «Неделя»; the app's own name for no screen */
export function startName(start: string | null): string {
	if (start === null) return '1%';
	const u = new URL(startOf(start), 'http://app.invalid');
	const tab = tabOf(u, 'today');
	return NAV_ITEMS.find((n) => n.tab === tab)?.label ?? '1%';
}

/** the manifest link of a screen */
export const manifestHref = (path: string) => `/manifest.webmanifest?start=${encodeURIComponent(startOf(path))}`;
