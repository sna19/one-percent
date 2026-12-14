/** Spec 007 A — «‹ previous screen»: nested screens get ?from=<tab> and go back to that tab. */
const TABS: Record<string, string> = {
	today: 'Навыки',
	deeds: 'Дела',
	week: 'Неделя',
	all: 'Все практики',
	inbox: 'Входящие',
	goals: 'Цели',
	links: 'Ссылки',
	pressure: 'Давление',
	food: 'Питание',
	program: 'Программа',
	memory: 'Память',
	settings: 'Настройки'
};
type From = 'today' | 'deeds' | 'week' | 'all' | 'inbox' | 'goals' | 'links' | 'pressure' | 'food' | 'program' | 'memory' | 'settings';

export function backFrom(search: { get(name: string): string | null }, fallback: From = 'today') {
	const from = search.get('from') ?? fallback;
	const tab = from in TABS ? from : fallback;
	const own = tab === 'goals' || tab === 'links' || tab === 'pressure' || tab === 'food' || tab === 'program' || tab === 'memory' || tab === 'settings';
	return { label: TABS[tab], href: tab === 'today' ? '/' : own ? `/${tab}` : `/?tab=${tab}` };
}
