import { and, desc, eq, gte, ne } from 'drizzle-orm';
import { addDays, isDateStr, weekStart, type DateStr } from '../dates.js';
import { appendTask, docToPlain, hasWord, isSpace, splitDoc, SHOW_PLACES, type InboxItemView, type ShowPlace, type Space, type WordFields } from '../inbox.js';
import { isLang, isSituation } from '../memory.js';
import { setting } from './appSettings.js';
import { isNoteDoc, isEmptyNote, NOTE_MAX, sanitizeLinks, type NoteDoc } from '../note.js';
import type { Db } from './db.js';
import { planItems, practices, goals, weekPlans, inboxItems, inboxFolders } from './schema.js';
import { asc, inArray } from 'drizzle-orm';
import { GOAL_ICON_NAMES } from '../goalIconNames.js';
import { palette } from '../palette.js';
import type { InboxFolderView } from '../inbox.js';
import { InputError, createGoal, createPractice } from './settings.js';
import { setPlanItem } from './plan.js';
import { plainToDoc } from '../inbox.js';
import { dayTitle } from '../today.js';
import { createStep } from './steps.js';

/** Spec 008 — «Входящие»: write in one touch, sort later. */

type Row = typeof inboxItems.$inferSelect;

const view = (r: Row): InboxItemView => ({
	id: r.id,
	clientId: r.clientId,
	text: JSON.parse(r.text),
	createdAt: r.createdAt,
	updatedAt: r.updatedAt,
	status: r.status,
	closedAt: r.closedAt,
	target: r.target,
	folderId: r.folderId,
	showOn: r.showOn as ShowPlace | null,
	pinnedAt: r.pinnedAt ?? null,
	space: r.space === 'memory' ? 'memory' : 'inbox',
	...(r.space === 'memory'
		? { lang: isLang(r.lang) ? r.lang : null, situation: isSituation(r.situation) ? r.situation : null, he: r.he, en: r.en, ru: r.ru, phrase: r.phrase }
		: {})
});

const spaceIn = (v: unknown): Space => (isSpace(v) ? v : 'inbox');

/** the word's fields as sent: the language and the place from their lists, the words and the phrase as text */
function wordFields(b: Record<string, unknown>): Partial<Row> {
	const out: Partial<Row> = {};
	const txt = (v: unknown, max: number, what: string) => {
		if (v === null || v === undefined) return null;
		if (typeof v !== 'string') throw new InputError(`${what}: нужен текст`);
		const t = v.trim();
		if (t.length > max) throw new InputError(`${what}: не длиннее ${max} знаков`);
		return t || null;
	};
	if ('lang' in b) out.lang = isLang(b.lang) ? b.lang : null;
	if ('situation' in b) out.situation = isSituation(b.situation) ? b.situation : null;
	for (const k of ['he', 'en', 'ru'] as const) if (k in b) out[k] = txt(b[k], 80, 'Слово');
	if ('phrase' in b) out.phrase = txt(b.phrase, 500, 'Фраза');
	return out;
}

function checkText(text: unknown): NoteDoc {
	if (!isNoteDoc(text)) throw new InputError('Запись в неверном формате');
	const doc = sanitizeLinks(text);
	if (isEmptyNote(doc)) throw new InputError('Пустая запись');
	if (JSON.stringify(doc).length > NOTE_MAX) throw new InputError('Запись слишком длинная');
	return doc;
}

const iso = (s: unknown, what: string) => {
	if (typeof s !== 'string' || Number.isNaN(Date.parse(s))) throw new InputError(`Неверное время: ${what}`);
	return new Date(s).toISOString();
};

/** Idempotent by clientId: the offline queue may send the same write twice. */
export function createItem(
	db: Db,
	b: { clientId: unknown; text: unknown; createdAt: unknown; folderId?: unknown; showOn?: unknown; space?: unknown; kind?: unknown } & Record<string, unknown>
): InboxItemView {
	if (typeof b.clientId !== 'string' || !/^[\w-]{8,64}$/.test(b.clientId)) throw new InputError('Неверный clientId');
	const doc = checkText(b.text);
	const at = iso(b.createdAt, 'создания');
	const showOn = place(b.showOn);
	// the space is the folder's; without a folder — as sent («Память» by a Shortcut may name the folder's kind)
	const f = folderRow(db, b.folderId);
	const space = f ? spaceIn(f.space) : spaceIn(b.space);
	const kindFolder =
		!f && space === 'memory' && typeof b.kind === 'string'
			? db.select({ id: inboxFolders.id }).from(inboxFolders).where(and(eq(inboxFolders.space, 'memory'), eq(inboxFolders.kind, b.kind))).get()
			: undefined;
	db.insert(inboxItems)
		// written into a folder that was deleted meanwhile (an offline write) — it lies without one
		.values({
			clientId: b.clientId,
			text: JSON.stringify(doc),
			createdAt: at,
			updatedAt: at,
			folderId: f?.id ?? kindFolder?.id ?? null,
			showOn,
			space,
			...(space === 'memory' ? wordFields(b) : {})
		})
		.onConflictDoNothing()
		.run();
	return view(db.select().from(inboxItems).where(eq(inboxItems.clientId, b.clientId)).get()!);
}

// ── shown on another screen (19.12.2026) ────────────────────────────────────

/** Where an item may be shown besides «Входящие» */
function place(v: unknown): ShowPlace | null {
	if (v === null || v === undefined) return null;
	if (!SHOW_PLACES.includes(v as ShowPlace)) throw new InputError('Неизвестный экран');
	return v as ShowPlace;
}

/** Mark or unmark. Not a change of the thought: `updatedAt` stays. Sorted items keep the mark but leave every list but «История». */
export function setShowOn(db: Db, id: number, v: unknown) {
	item(db, id);
	db.update(inboxItems).set({ showOn: place(v) }).where(eq(inboxItems.id, id)).run();
}

/** 2.1.2027 — «Закрепить» / «Открепить» (the paperclip): on top of the feed. Not a change of the record: `updatedAt` stays. */
export function setPinned(db: Db, id: number, on: unknown) {
	item(db, id);
	db.update(inboxItems).set({ pinnedAt: on === true ? new Date().toISOString() : null }).where(eq(inboxItems.id, id)).run();
}

// ── folders (30.11.2026) ───────────────────────────────────────────────────

function folderRow(db: Db, v: unknown) {
	if (!Number.isInteger(v)) return null;
	return db.select({ id: inboxFolders.id, space: inboxFolders.space }).from(inboxFolders).where(eq(inboxFolders.id, v as number)).get() ?? null;
}
function folderOrNull(db: Db, v: unknown): number | null {
	return folderRow(db, v)?.id ?? null;
}

export function listFolders(db: Db, space: Space = 'inbox'): InboxFolderView[] {
	return db
		.select()
		.from(inboxFolders)
		.where(eq(inboxFolders.space, space))
		.orderBy(asc(inboxFolders.name), asc(inboxFolders.id))
		.all()
		.map((f) => ({ ...f, space: spaceIn(f.space) }));
}

/** What may be set on a folder: a name; a picture as a goal's (Spec 013 A); a palette colour */
function folderFields(b: Record<string, unknown>, creating: boolean) {
	const out: Partial<typeof inboxFolders.$inferInsert> = {};
	if (b.name !== undefined || creating) {
		const name = typeof b.name === 'string' ? b.name.trim() : '';
		if (!name) throw new InputError('Назовите папку');
		if (name.length > 60) throw new InputError('Название папки — до 60 знаков');
		out.name = name;
	}
	if (b.imageKind !== undefined) {
		const value = String(b.imageValue ?? '').trim();
		if (b.imageKind === 'icon') {
			if (!GOAL_ICON_NAMES.has(value)) throw new InputError('Такой иконки нет в наборе');
		} else if (b.imageKind === 'emoji') {
			if (!value || [...value].length > 8) throw new InputError('Одно эмодзи');
		} else if (b.imageKind === 'text') {
			if ([...value].length > 3) throw new InputError('Текст образа — до трёх символов');
		} else throw new InputError('Неверный образ');
		out.imageKind = b.imageKind;
		out.imageValue = value;
	}
	if (b.color !== undefined) {
		if (typeof b.color !== 'string' || !(b.color in palette)) throw new InputError('Такого цвета нет в палитре');
		out.color = b.color;
	}
	// «Память»: a folder of words has the word's fields; the other kinds only say what it was made for
	if (b.kind !== undefined) out.kind = b.kind === 'words' ? 'words' : null;
	return out;
}

export function createFolder(db: Db, b: Record<string, unknown>): InboxFolderView {
	const at = new Date().toISOString();
	const f = db.insert(inboxFolders).values({ name: '', ...folderFields(b, true), space: spaceIn(b.space), createdAt: at, updatedAt: at }).returning().get();
	return { ...f, space: spaceIn(f.space) };
}

export function updateFolder(db: Db, id: number, b: Record<string, unknown>) {
	if (!folderOrNull(db, id)) throw new InputError('Папка не найдена');
	db.update(inboxFolders).set({ ...folderFields(b, false), updatedAt: new Date().toISOString() }).where(eq(inboxFolders.id, id)).run();
}

/** The folder goes, its items stay — without a folder (also the sorted ones in «История») */
export function deleteFolder(db: Db, id: number) {
	if (!folderOrNull(db, id)) throw new InputError('Папка не найдена');
	db.transaction((tx) => {
		tx.update(inboxItems).set({ folderId: null }).where(eq(inboxItems.folderId, id)).run();
		tx.delete(inboxFolders).where(eq(inboxFolders.id, id)).run();
	});
}

/**
 * Items into a folder, or out of any (null). Moving is not a change of the thought: `updatedAt` stays. A folder of
 * the other space carries them there (29.12.2026: «перенести из входящих в слова и обратно»); out of any folder —
 * into `space` if one is named, else where they are.
 */
export function moveItems(db: Db, ids: unknown, folderId: unknown, space?: unknown): number {
	const list = Array.isArray(ids) ? [...new Set(ids.filter((x) => Number.isInteger(x)))] as number[] : [];
	if (!list.length) return 0;
	const set: Partial<Row> = { folderId: null };
	if (folderId !== null && folderId !== undefined) {
		const f = folderRow(db, folderId);
		if (!f) throw new InputError('Папка не найдена');
		set.folderId = f.id;
		set.space = spaceIn(f.space);
	} else if (isSpace(space)) set.space = space;
	// a record that changes its space is a record to work on there: open again; a thought keeps its «Давление» mark only in «Входящие»
	return db.transaction((tx) => {
		let n = 0;
		for (const id of list) {
			const r = tx.select().from(inboxItems).where(eq(inboxItems.id, id)).get();
			if (!r) continue;
			const across = set.space !== undefined && set.space !== r.space;
			const extra: Partial<Row> = across ? { status: 'open', closedAt: null, target: null, ...(set.space === 'memory' ? { showOn: null } : {}) } : {};
			n += tx.update(inboxItems).set({ ...set, ...extra }).where(eq(inboxItems.id, id)).run().changes;
		}
		return n;
	});
}

/**
 * Open items, newest first; and closed or sorted ones of the last 30 days for «История». In «Память» what is done
 * (a word found, a teaching learnt) is what was gathered: it stays in the list for good.
 */
export function listInbox(db: Db, now = new Date(), space: Space = 'inbox') {
	const open = db
		.select()
		.from(inboxItems)
		.where(and(eq(inboxItems.space, space), eq(inboxItems.status, 'open')))
		.orderBy(desc(inboxItems.createdAt))
		.all();
	const since = new Date(now.getTime() - setting(db, 'inbox.history_days') * 86_400_000).toISOString();
	const history = db
		.select()
		.from(inboxItems)
		.where(and(eq(inboxItems.space, space), ne(inboxItems.status, 'open')))
		.orderBy(desc(inboxItems.closedAt))
		.all()
		.filter((r) => (space === 'memory' && r.status === 'done') || (r.closedAt ?? '') >= since);
	return { open: open.map(view), history: history.map(view), folders: listFolders(db, space) };
}

/** the tab's counter: thoughts waiting in «Входящие» */
export function openCount(db: Db): number {
	return db
		.select({ id: inboxItems.id })
		.from(inboxItems)
		.where(and(eq(inboxItems.space, 'inbox'), eq(inboxItems.status, 'open')))
		.all().length;
}

function item(db: Db, id: number, open = true): Row {
	const r = db.select().from(inboxItems).where(eq(inboxItems.id, id)).get();
	if (!r) throw new InputError('Запись не найдена');
	if (open && r.status !== 'open') throw new InputError('Запись уже разобрана');
	return r;
}

/** The text may be corrected before sorting. */
export function editItem(db: Db, id: number, text: unknown) {
	// a record of «Память» stays editable when done: it is what is being remembered
	const r = item(db, id, false);
	if (r.space !== 'memory' && r.status !== 'open') throw new InputError('Запись уже разобрана');
	const doc = checkText(text);
	db.update(inboxItems).set({ text: JSON.stringify(doc), updatedAt: new Date().toISOString() }).where(eq(inboxItems.id, id)).run();
}

function close(db: Db, id: number, status: 'done' | 'processed' | 'deleted', target: string | null) {
	db.update(inboxItems).set({ status, target, closedAt: new Date().toISOString() }).where(eq(inboxItems.id, id)).run();
}

/** «Сделано» (a two-minute thought, done at once) or «Удалить». */
export function closeItem(db: Db, id: number, status: 'done' | 'deleted') {
	item(db, id);
	close(db, id, status, null);
}

/**
 * «Память»: the word's fields. A word written where there was none makes the record found (done); all of them
 * emptied — back to «найти». Not a change of the text: `updatedAt` stays.
 */
export function setWord(db: Db, id: number, b: Record<string, unknown>) {
	const r = item(db, id, false);
	if (r.space !== 'memory') throw new InputError('Слово — только у записей «Памяти»');
	const set = wordFields(b);
	const had = hasWord(r as WordFields);
	const has = hasWord({ ...r, ...set } as WordFields);
	if (!had && has && r.status === 'open') Object.assign(set, { status: 'done', closedAt: new Date().toISOString(), target: null });
	if (had && !has && r.status === 'done') Object.assign(set, { status: 'open', closedAt: null });
	if (Object.keys(set).length) db.update(inboxItems).set(set).where(eq(inboxItems.id, id)).run();
}

/** From «История» back to the open list. What it was sorted into stays where it went. */
export function restoreItem(db: Db, id: number) {
	const r = item(db, id, false);
	if (r.status === 'open') return;
	db.update(inboxItems).set({ status: 'open', closedAt: null, target: null }).where(eq(inboxItems.id, id)).run();
}

function practice(db: Db, id: number) {
	const p = db.select().from(practices).where(eq(practices.id, id)).get();
	if (!p || p.archivedAt) throw new InputError('Практика не найдена');
	return p;
}

/** «В заметку практики»: a checklist item at the end of the standing note («Всегда»). */
export function toPracticeNote(db: Db, id: number, practiceId: number) {
	const r = item(db, id);
	const p = practice(db, practiceId);
	const note = appendTask(p.note ? (JSON.parse(p.note) as NoteDoc) : null, JSON.parse(r.text));
	const json = JSON.stringify(note);
	if (json.length > NOTE_MAX) throw new InputError('Заметка станет слишком длинной');
	db.transaction((tx) => {
		tx.update(practices).set({ note: json, noteUpdatedAt: new Date().toISOString() }).where(eq(practices.id, practiceId)).run();
		close(tx as unknown as Db, id, 'processed', `Заметка «Всегда»: ${p.title}`);
	});
}

/**
 * «В заметку дня»: a checklist item in the day note of a practice. A day without the practice in its plan
 * is refused unless `addToPlan` (then it is planned first; only today and later can be).
 */
export function toDayNote(db: Db, id: number, practiceId: number, date: DateStr, today: DateStr, addToPlan: boolean) {
	if (!isDateStr(date) || !isDateStr(today)) throw new InputError('Неверная дата');
	const r = item(db, id);
	const p = practice(db, practiceId);
	db.transaction((tx) => {
		const t = tx as unknown as Db;
		const find = () => t.select().from(planItems).where(and(eq(planItems.practiceId, practiceId), eq(planItems.date, date))).get();
		let pi = find();
		if (!pi) {
			if (!addToPlan) throw new InputError('not_planned');
			setPlanItem(t, weekStart(date), today, practiceId, date, true);
			pi = find()!;
		}
		const note = appendTask(pi.note ? (JSON.parse(pi.note) as NoteDoc) : null, JSON.parse(r.text));
		const json = JSON.stringify(note);
		if (json.length > NOTE_MAX) throw new InputError('Заметка станет слишком длинной');
		t.update(planItems).set({ note: json, noteUpdatedAt: new Date().toISOString() }).where(eq(planItems.id, pi.id)).run();
		close(t, id, 'processed', `Заметка дня, ${dayTitle(date)}: ${p.title}`);
	});
}

/** «Новая практика»: title = first paragraph, the rest goes to the standing note. Returns the new practice. */
export function toNewPractice(db: Db, id: number, goalId: number): number {
	const r = item(db, id);
	const { title, rest } = splitDoc(JSON.parse(r.text));
	let pid = 0;
	db.transaction((tx) => {
		const t = tx as unknown as Db;
		pid = createPractice(t, goalId);
		t.update(practices)
			.set({ title: title.slice(0, 200), ...(rest ? { note: JSON.stringify(rest), noteUpdatedAt: new Date().toISOString() } : {}) })
			.where(eq(practices.id, pid))
			.run();
		close(t, id, 'processed', `Новая практика: ${title.slice(0, 200)}`);
	});
	return pid;
}

/** «Новая цель»: title = first paragraph, the rest goes to «Направление — зачем». Returns the new goal. */
export function toNewGoal(db: Db, id: number, categoryId: number): number {
	const r = item(db, id);
	const { title, rest } = splitDoc(JSON.parse(r.text));
	let gid = 0;
	db.transaction((tx) => {
		const t = tx as unknown as Db;
		gid = createGoal(t, categoryId);
		t.update(goals).set({ title: title.slice(0, 200), direction: rest ? docToPlain(rest) : '' }).where(eq(goals.id, gid)).run();
		close(t, id, 'processed', `Новая цель: ${title.slice(0, 200)}`);
	});
	return gid;
}

/** #28 «Шаг цели»: title = first paragraph, the rest is the step's note. Returns the step. */
export function toStep(db: Db, id: number, goalId: number): number {
	const r = item(db, id);
	const { title, rest } = splitDoc(JSON.parse(r.text));
	const g = db.select().from(goals).where(eq(goals.id, goalId)).get();
	if (!g) throw new InputError('Цель не найдена');
	let sid = 0;
	db.transaction((tx) => {
		const t = tx as unknown as Db;
		sid = createStep(t, { goalId, title: title.slice(0, 300), note: rest });
		close(t, id, 'processed', `Дело: ${g.title}`);
	});
	return sid;
}

/** Days offered for «В заметку дня»: today up to the end of the last planned week (at least next week). */
export function dayChoices(db: Db, today: DateStr): DateStr[] {
	const last = db.select({ s: weekPlans.weekStart }).from(weekPlans).orderBy(desc(weekPlans.weekStart)).get()?.s;
	const end = [addDays(weekStart(today), 13), last ? addDays(last, 6) : today].sort().pop()!;
	const out: DateStr[] = [];
	for (let d = today; d <= end && out.length < 60; d = addDays(d, 1)) out.push(d);
	return out;
}
