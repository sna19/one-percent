import type { Component } from 'svelte';
import InboxIcon from '@lucide/svelte/icons/inbox';
import Sprout from '@lucide/svelte/icons/sprout';
import ListChecks from '@lucide/svelte/icons/list-checks';
import CalendarDays from '@lucide/svelte/icons/calendar-days';
import Target from '@lucide/svelte/icons/target';
import LinkIcon from '@lucide/svelte/icons/link';
import HeartPulse from '@lucide/svelte/icons/heart-pulse';
import Utensils from '@lucide/svelte/icons/utensils';
import Salad from '@lucide/svelte/icons/salad';
import Brain from '@lucide/svelte/icons/brain';
import SettingsIcon from '@lucide/svelte/icons/settings';
import type { DateStr } from './dates.js';

/**
 * #21 (Spec 007 addendum) — tabs as in iOS: the bar is on every screen and each tab keeps its own stack.
 * Leaving «Неделя › План» for «Входящие» and tapping «Неделя» again brings back the plan at the same scroll;
 * a second tap on the active tab goes to its root. The memory lives in this module: it survives moving
 * between screens, not a reload — a cold start opens on «Сегодня» as before (Spec 004).
 */
export type Tab = 'inbox' | 'today' | 'deeds' | 'week' | 'goals' | 'links' | 'pressure' | 'food' | 'program' | 'memory' | 'settings';

export const ROOT: Record<Tab, string> = {
	inbox: '/?tab=inbox',
	today: '/',
	deeds: '/?tab=deeds',
	week: '/?tab=week',
	goals: '/goals',
	links: '/links',
	pressure: '/pressure',
	food: '/food',
	program: '/program',
	memory: '/memory',
	settings: '/settings'
};
const isTab = (t: string | null): t is Tab => !!t && t in ROOT;

/**
 * The bar is the standard of all the owner's apps (owner 7.12.2026: «снизу, иконки, три точки, остальное меню»):
 * up to four chosen sections as icons, «⋯ Ещё» with the rest as tiles, the order set in «Приложение».
 */
export interface NavItem {
	tab: Tab;
	label: string;
	icon: Component<{ size?: number; strokeWidth?: number }>;
}
export const NAV_ITEMS: NavItem[] = [
	// owner 8.12.2026: skills and deeds are two different things — two sections, two icons
	{ tab: 'today', label: 'Навыки', icon: Sprout },
	{ tab: 'deeds', label: 'Дела', icon: ListChecks },
	{ tab: 'inbox', label: 'Входящие', icon: InboxIcon },
	{ tab: 'week', label: 'Неделя', icon: CalendarDays },
	{ tab: 'goals', label: 'Цели', icon: Target },
	{ tab: 'links', label: 'Ссылки', icon: LinkIcon },
	{ tab: 'pressure', label: 'Давление', icon: HeartPulse },
	// owner 9.12.2026: «добавь кнопку и там делай все что связано с трекером калорий»
	{ tab: 'food', label: 'Питание', icon: Utensils },
	// Spec 014, owner 13.12.2026: «будет новая иконка в 1%, но интегрирована с калориями и весом»
	{ tab: 'program', label: 'Программа', icon: Salad },
	// owner 14.12.2026: «в 1% разработаем эти аппликации и я смогу тренировать мою память»
	{ tab: 'memory', label: 'Память', icon: Brain },
	{ tab: 'settings', label: 'Настройки', icon: SettingsIcon }
];
/**
 * Five sections and «Ещё», as this app had five tabs before (the other apps keep four): skills and deeds apart, food
 * (9.12.2026: written every meal, so on the bar), the pressure and the week; the goals and the inbox are in «Ещё».
 */
export const BAR_DEFAULT: Tab[] = ['today', 'deeds', 'food', 'pressure', 'week'];
export const BAR_MAX = 5;

/** The tab a screen belongs to: a root by its ?tab, a nested screen by ?from, otherwise the stack it was opened in. */
type Loc = { pathname: string; search: string; searchParams: { get(name: string): string | null } };

export function tabOf(url: Loc, current: Tab): Tab {
	if (url.pathname === '/goals') return 'goals';
	if (url.pathname === '/links') return 'links';
	if (url.pathname === '/pressure') return 'pressure';
	if (url.pathname === '/food') return 'food';
	if (url.pathname === '/program') return 'program';
	if (url.pathname === '/memory') return 'memory';
	if (url.pathname === '/') {
		const t = url.searchParams.get('tab');
		// #27: «Все практики» left the tab bar — it belongs to the tab it was opened from
		if (t === 'all') {
			const f = url.searchParams.get('from');
			return isTab(f) ? f : current;
		}
		return isTab(t) ? t : 'today';
	}
	const f = url.searchParams.get('from');
	if (isTab(f)) return f;
	// «Настройки» opened from «Ещё» is a section of its own; opened by the gear of a screen it stays in that stack
	if (url.pathname === '/settings') return 'settings';
	return current;
}

export const keyOf = (url: Loc) => url.pathname + url.search;

/** the bar kept on the device: a phone and a desk may want different ones */
export function cleanBar(list: unknown): Tab[] {
	const out = [...new Set((Array.isArray(list) ? list : []).filter((x): x is Tab => typeof x === 'string' && isTab(x)))].slice(0, BAR_MAX);
	return out.length ? out : [...BAR_DEFAULT];
}
const BAR_KEY = 'one-percent-nav-bar';

/** the bar with «Питание» put in after «Навыки»/«Дела»; a full bar drops the goals, or its last section */
export function withFood(bar: Tab[]): Tab[] {
	if (bar.includes('food')) return bar;
	const next = [...bar];
	const after = Math.max(next.indexOf('today'), next.indexOf('deeds'));
	next.splice(after + 1, 0, 'food');
	if (next.length <= BAR_MAX) return next;
	const g = next.indexOf('goals');
	if (g >= 0) next.splice(g, 1);
	return next.slice(0, BAR_MAX);
}

class Nav {
	tab = $state<Tab>('today');
	/** the sections on the bar, in the owner's order; the rest are under «Ещё» */
	bar = $state<Tab[]>([...BAR_DEFAULT]);
	/** the last screen of each tab's stack */
	last: Partial<Record<Tab, string>> = {};
	/** scroll position of each screen, by path and query */
	scroll = new Map<string, number>();
	/** «Сегодня» and «Неделя» state that a screen of the same route would lose: the day, the open card, the week */
	home: { viewDay?: DateStr; expanded?: number | null; start?: DateStr; at?: number; food?: DateStr } = {};
	/** Spec 013: horizontal scroll of each «Цели» ribbon, by category */
	ribbons = new Map<number, number>();
	/** bumped on a second tap of the active root tab: the screen goes back to its start (today, top) */
	rootTap = $state(0);

	/**
	 * Scrolls to the remembered place of `key`. The screen may still be filling (the week comes from the
	 * cache or the server), so it keeps trying for up to two seconds until the page is tall enough.
	 */
	restore(key: string) {
		const y = this.scroll.get(key);
		if (y === undefined) return;
		const until = Date.now() + 2000;
		const go = () => {
			if (document.documentElement.scrollHeight >= y + window.innerHeight || Date.now() > until) window.scrollTo(0, y);
			else requestAnimationFrame(go);
		};
		requestAnimationFrame(go);
	}

	loadBar() {
		try {
			const raw = localStorage.getItem(BAR_KEY);
			if (raw) this.bar = cleanBar(JSON.parse(raw));
			// 8.12.2026: «Дела» became a section of its own — a bar set before it gets it once, next to the skills
			if (raw && !localStorage.getItem(`${BAR_KEY}-deeds`)) {
				localStorage.setItem(`${BAR_KEY}-deeds`, '1');
				if (!this.bar.includes('deeds')) {
					const i = this.bar.indexOf('today');
					const next = [...this.bar];
					next.splice(i < 0 ? 0 : i + 1, 0, 'deeds');
					this.setBar(next.slice(0, BAR_MAX));
				}
			}
			// 9.12.2026: «Питание» is written at every meal — a bar set before it gets it once, after the skills and deeds;
			// a full bar gives up the goals (looked at weekly, one tap away in «Ещё»), else its last section
			if (raw && !localStorage.getItem(`${BAR_KEY}-food`)) {
				localStorage.setItem(`${BAR_KEY}-food`, '1');
				if (!this.bar.includes('food')) this.setBar(withFood(this.bar));
			}
		} catch {
			/* private mode: the usual bar */
		}
	}
	setBar(list: Tab[]) {
		this.bar = cleanBar(list);
		try {
			localStorage.setItem(BAR_KEY, JSON.stringify(this.bar));
		} catch {
			/* private mode */
		}
	}
	/** one place up or down; the edge stays the edge */
	moveInBar(i: number, d: -1 | 1) {
		const list = [...this.bar];
		if (i + d < 0 || i + d >= list.length) return;
		[list[i], list[i + d]] = [list[i + d], list[i]];
		this.setBar(list);
	}
}

export const nav = new Nav();

/** The screen of the root page: a tab of it, or «Все практики» (#27: no longer a tab). */
export function screenOf(url: Loc): 'inbox' | 'today' | 'deeds' | 'week' | 'all' {
	const t = url.searchParams.get('tab');
	return t === 'inbox' || t === 'deeds' || t === 'week' || t === 'all' ? t : 'today';
}
