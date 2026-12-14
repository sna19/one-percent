import { desc, eq, gte } from 'drizzle-orm';
import { addDays, isDateStr, type DateStr } from '../dates.js';
import { isLang, isSituation, type Lang, type MemoryDay, type MemoryWord } from '../memory.js';
import type { Db } from './db.js';
import { memoryWords } from './schema.js';
import { InputError } from './settings.js';

const MAX_TEXT = 500;
const MAX_WORD = 80;

type Row = typeof memoryWords.$inferSelect;
const view = ({ createdAt: _, ...r }: Row): MemoryWord => ({ ...r, situation: isSituation(r.situation) ? r.situation : null });

const textOf = (v: unknown, max: number, what: string): string | null => {
	if (v === null || v === undefined) return null;
	if (typeof v !== 'string') throw new InputError(`${what}: нужен текст`);
	const t = v.trim();
	if (t.length > max) throw new InputError(`${what}: не длиннее ${max} знаков`);
	return t || null;
};

/** a word that did not come: what was meant is enough; the language and the situation help to see a pattern */
export function addWord(db: Db, b: { date?: unknown; text?: unknown; lang?: unknown; situation?: unknown }): number {
	const text = textOf(b.text, MAX_TEXT, 'Описание');
	if (!text) throw new InputError('Опишите, что хотели сказать');
	if (!isDateStr(b.date)) throw new InputError('Нужна дата');
	if (!isLang(b.lang)) throw new InputError('Выберите язык');
	const situation = b.situation === null || b.situation === undefined || b.situation === '' ? null : isSituation(b.situation) ? b.situation : null;
	return db.insert(memoryWords).values({ date: b.date, text, lang: b.lang, situation }).returning({ id: memoryWords.id }).get().id;
}

/** the word found (in any of the three languages), the phrase, or the description and the language changed */
export function updateWord(db: Db, id: unknown, b: Record<string, unknown>) {
	const r = db.select().from(memoryWords).where(eq(memoryWords.id, Number(id))).get();
	if (!r) throw new InputError('Запись не найдена');
	const set: Partial<Row> = {};
	if ('text' in b) {
		const t = textOf(b.text, MAX_TEXT, 'Описание');
		if (!t) throw new InputError('Опишите, что хотели сказать');
		set.text = t;
	}
	if ('lang' in b) {
		if (!isLang(b.lang)) throw new InputError('Выберите язык');
		set.lang = b.lang;
	}
	if ('situation' in b) set.situation = isSituation(b.situation) ? b.situation : null;
	for (const k of ['he', 'en', 'ru'] as const) if (k in b) set[k] = textOf(b[k], MAX_WORD, 'Слово');
	if ('phrase' in b) set.phrase = textOf(b.phrase, MAX_TEXT, 'Фраза');
	const next = { ...r, ...set };
	const found = !!(next.he || next.en || next.ru);
	// found keeps the moment it was first found; emptied — back to «найти»
	set.foundAt = found ? (r.foundAt ?? new Date().toISOString()) : null;
	db.update(memoryWords).set(set).where(eq(memoryWords.id, r.id)).run();
}

export function deleteWord(db: Db, id: unknown) {
	const n = db.delete(memoryWords).where(eq(memoryWords.id, Number(id))).run().changes;
	if (!n) throw new InputError('Запись не найдена');
}

export function memoryOf(db: Db, today: DateStr): MemoryDay {
	const all = db.select().from(memoryWords).orderBy(desc(memoryWords.date), desc(memoryWords.id)).all().map(view);
	const recent = db.select({ lang: memoryWords.lang }).from(memoryWords).where(gte(memoryWords.date, addDays(today, -6))).all();
	const by: Record<Lang, number> = { he: 0, en: 0, ru: 0 };
	for (const r of recent) by[r.lang]++;
	return {
		open: all.filter((w) => !w.foundAt),
		found: all.filter((w) => !!w.foundAt).sort((a, b) => b.foundAt!.localeCompare(a.foundAt!)),
		week: { total: recent.length, by }
	};
}
