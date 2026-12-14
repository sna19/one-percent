import type { DateStr } from './dates.js';

/**
 * «Память» (owner 14.12.2026: «в 1% разработаем эти аппликации и я смогу тренировать мою память»). Step 1 — «Забыл
 * слово»: the moment a word does not come is written in seconds (what was meant, the language, where), the word is
 * found later in three languages with a phrase from his own life — and becomes a card to repeat (the next step).
 */
export type Lang = 'he' | 'en' | 'ru';
export const LANGS: { key: Lang; label: string; short: string }[] = [
	{ key: 'he', label: 'Иврит', short: 'עב' },
	{ key: 'en', label: 'English', short: 'EN' },
	{ key: 'ru', label: 'Русский', short: 'РУ' }
];
export const isLang = (v: unknown): v is Lang => v === 'he' || v === 'en' || v === 'ru';

export type Situation = 'meeting' | 'talk' | 'reading' | 'writing';
export const SITUATIONS: { key: Situation; label: string }[] = [
	{ key: 'meeting', label: 'Встреча' },
	{ key: 'talk', label: 'Разговор' },
	{ key: 'reading', label: 'Чтение' },
	{ key: 'writing', label: 'Письмо' }
];
export const isSituation = (v: unknown): v is Situation => SITUATIONS.some((s) => s.key === v);

export interface MemoryWord {
	id: number;
	date: DateStr;
	/** what was meant, in other words */
	text: string;
	/** the language the word was missing in */
	lang: Lang;
	situation: Situation | null;
	he: string | null;
	en: string | null;
	ru: string | null;
	/** a phrase from his own life with the word */
	phrase: string | null;
	foundAt: string | null;
}

export interface MemoryDay {
	/** not found yet, the newest first */
	open: MemoryWord[];
	/** found, the newest first */
	found: MemoryWord[];
	/** the last 7 days: how many words did not come, by language */
	week: { total: number; by: Record<Lang, number> };
}

