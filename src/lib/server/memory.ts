import { desc, eq } from 'drizzle-orm';
import { addDays, isDateStr, type DateStr } from '../dates.js';
import { isKind, isLang, isSituation, type Kind, type Lang, type MemoryDay, type MemoryWord } from '../memory.js';
import { docToPlain } from '../inbox.js';
import { isEmptyNote, isNoteDoc, NOTE_MAX, richDoc, sanitizeLinks } from '../note.js';
import type { Db } from './db.js';
import { memoryWords } from './schema.js';
import { InputError } from './settings.js';

const MAX_TEXT = 500;
const MAX_WORD = 80;

type Row = typeof memoryWords.$inferSelect;
const view = ({ createdAt: _, ...r }: Row): MemoryWord => {
	const doc = richDoc(r.text) ?? { type: 'doc', content: [] };
	return { ...r, kind: isKind(r.kind) ? r.kind : 'word', doc, plain: docToPlain(doc), situation: isSituation(r.situation) ? r.situation : null };
};

/**
 * The record's text: plain text (a Shortcut, a quick line) is kept as it is; a formatted note (the editor, 29.12.2026:
 * «нет богатого редактора, как во входящих») is kept as its JSON.
 */
function bodyOf(v: unknown): string | null {
	if (isNoteDoc(v)) {
		const doc = sanitizeLinks(v);
		if (isEmptyNote(doc)) return null;
		const s = JSON.stringify(doc);
		if (s.length > NOTE_MAX) throw new InputError('Запись слишком длинная');
		return s;
	}
	return textOf(v, NOTE_MAX, 'Описание');
}
const kindIn = (v: unknown): Kind => (isKind(v) ? v : 'word');

const textOf = (v: unknown, max: number, what: string): string | null => {
	if (v === null || v === undefined) return null;
	if (typeof v !== 'string') throw new InputError(`${what}: нужен текст`);
	const t = v.trim();
	if (t.length > max) throw new InputError(`${what}: не длиннее ${max} знаков`);
	return t || null;
};

/** a word that did not come: what was meant is enough; the language and the situation help to see a pattern */
export function addWord(db: Db, b: { date?: unknown; text?: unknown; lang?: unknown; situation?: unknown; kind?: unknown }): number {
	const kind = kindIn(b.kind);
	const text = bodyOf(b.text);
	if (!text) throw new InputError(kind === 'word' ? 'Опишите, что хотели сказать' : 'Пустая запись');
	if (!isDateStr(b.date)) throw new InputError('Нужна дата');
	// the language matters for a word; another record keeps the one chosen, or Russian
	if (kind === 'word' && !isLang(b.lang)) throw new InputError('Выберите язык');
	const lang: Lang = isLang(b.lang) ? b.lang : 'ru';
	const situation = b.situation === null || b.situation === undefined || b.situation === '' ? null : isSituation(b.situation) ? b.situation : null;
	return db.insert(memoryWords).values({ kind, date: b.date, text, lang, situation }).returning({ id: memoryWords.id }).get().id;
}

/** the word found (in any of the three languages), the phrase, or the description and the language changed */
export function updateWord(db: Db, id: unknown, b: Record<string, unknown>) {
	const r = db.select().from(memoryWords).where(eq(memoryWords.id, Number(id))).get();
	if (!r) throw new InputError('Запись не найдена');
	const set: Partial<Row> = {};
	if ('kind' in b) set.kind = kindIn(b.kind);
	if ('text' in b) {
		const t = bodyOf(b.text);
		if (!t) throw new InputError('Пустая запись');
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
	// done keeps the moment it was first done; a word is done when found, emptied — back to «найти»; another
	// record is done when marked «проработано»
	const done = next.kind === 'word' ? !!(next.he || next.en || next.ru) : 'done' in b ? !!b.done : !!r.foundAt && r.kind !== 'word';
	set.foundAt = done ? (r.foundAt ?? new Date().toISOString()) : null;
	db.update(memoryWords).set(set).where(eq(memoryWords.id, r.id)).run();
}

export function deleteWord(db: Db, id: unknown) {
	const n = db.delete(memoryWords).where(eq(memoryWords.id, Number(id))).run().changes;
	if (!n) throw new InputError('Запись не найдена');
}

export function memoryOf(db: Db, today: DateStr): MemoryDay {
	const all = db.select().from(memoryWords).orderBy(desc(memoryWords.date), desc(memoryWords.id)).all().map(view);
	const from = addDays(today, -6);
	const recent = all.filter((w) => w.kind === 'word' && w.date >= from);
	const by: Record<Lang, number> = { he: 0, en: 0, ru: 0 };
	for (const r of recent) by[r.lang]++;
	return {
		open: all.filter((w) => !w.foundAt),
		found: all.filter((w) => !!w.foundAt).sort((a, b) => b.foundAt!.localeCompare(a.foundAt!)),
		week: { total: recent.length, by }
	};
}
