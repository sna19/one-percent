import type { DateStr } from './dates.js';
import type { NoteDoc } from './note.js';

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

/**
 * 29.12.2026 (owner): «не только слов, но и практик наставлений, проработки вопросов и поведений». A record is of
 * one kind; the kind is the tab of the screen. A word waits until it is found in a language; the others wait until
 * marked «проработано».
 */
export type Kind = 'word' | 'teaching' | 'question' | 'behavior';
export const KINDS: { key: Kind; label: string; open: string; done: string; place: string }[] = [
	{ key: 'word', label: 'Слово', open: 'Найти слово', done: 'Найдено', place: 'Что хотели сказать — другими словами' },
	{ key: 'teaching', label: 'Наставление', open: 'Практиковать', done: 'Усвоено', place: 'Наставление — своими словами…' },
	{ key: 'question', label: 'Вопрос', open: 'Проработать', done: 'Проработано', place: 'Вопрос, который стоит продумать…' },
	{ key: 'behavior', label: 'Поведение', open: 'Проработать', done: 'Проработано', place: 'Что произошло и как хочу вести себя…' }
];
export const isKind = (v: unknown): v is Kind => KINDS.some((k) => k.key === v);
export const kindOf = (k: Kind) => KINDS.find((x) => x.key === k)!;

export interface MemoryWord {
	id: number;
	kind: Kind;
	date: DateStr;
	/** what was meant, in other words — as stored: plain text, or a note document as JSON */
	text: string;
	/** the text as a note document (formatting kept) and as plain text */
	doc: NoteDoc;
	plain: string;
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

