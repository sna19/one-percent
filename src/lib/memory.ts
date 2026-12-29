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
 * 29.12.2026: «Память» is a space of the inbox's engine (inbox.ts); its first folders are made from what were its kinds.
 * `words` is a folder whose records have the word's fields (the language, the place, three words, a phrase).
 */
export const MEMORY_FOLDERS = [
	{ kind: 'words', name: 'Слова', emoji: '🔤', color: 'blue' },
	{ kind: 'teaching', name: 'Наставления', emoji: '🧭', color: 'amber' },
	{ kind: 'question', name: 'Вопросы', emoji: '❓', color: 'violet' },
	{ kind: 'behavior', name: 'Поведение', emoji: '🌱', color: 'green' }
] as const;
/** the folder kind of an old record kind */
export const KIND_FOLDER: Record<string, string> = { word: 'words', teaching: 'teaching', question: 'question', behavior: 'behavior' };
