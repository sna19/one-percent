import { GOAL_ICON_NAMES } from '../goalIconNames.js';
import { asc, eq, max } from 'drizzle-orm';
import { paletteKeys } from '../palette.js';
import { isEmptyNote, isNoteDoc, NOTE_MAX, sanitizeLinks } from '../note.js';
import type { Db } from './db.js';
import { categories, formats, goals, planTemplates, practices, skillTabs } from './schema.js';
import { getPlanLimit, setPlanLimit } from './plan.js';

export class InputError extends Error {}

const now = () => new Date().toISOString();

function str(f: FormData, k: string, required = true, max = 200): string {
	const v = String(f.get(k) ?? '').trim();
	if (required && !v) throw new InputError('Заполните все поля');
	if (v.length > max) throw new InputError('Слишком длинное значение');
	return v;
}

function num(f: FormData, k: string): number {
	const v = Number(String(f.get(k) ?? '').replace(',', '.'));
	if (!Number.isFinite(v) || v <= 0) throw new InputError('Минимум и норма — положительные числа');
	return v;
}

function id(f: FormData, k = 'id'): number | undefined {
	const raw = f.get(k);
	if (raw === null || raw === '') return undefined;
	const v = Number(raw);
	if (!Number.isInteger(v) || v <= 0) throw new InputError('Неверный идентификатор');
	return v;
}

/** Weekday checkboxes (0 Sun … 6 Sat) → '1,5,6', or null for none. */
function days(f: FormData): string | null {
	const ds = [...new Set(f.getAll('defaultDays').map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
	return ds.length ? ds.sort().join(',') : null;
}

const need = (v: number | undefined, what: string) => {
	if (v === undefined) throw new InputError(`Выберите ${what}`);
	return v;
};

export function loadSettings(db: Db) {
	return {
		categories: db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)).all(),
		goals: db.select().from(goals).orderBy(asc(goals.sortOrder), asc(goals.id)).all(),
		formats: db.select().from(formats).orderBy(asc(formats.sortOrder), asc(formats.id)).all(),
		templates: db.select().from(planTemplates).orderBy(asc(planTemplates.sortOrder), asc(planTemplates.id)).all(),
		planLimit: getPlanLimit(db),
		practices: db.select().from(practices).orderBy(asc(practices.sortOrder), asc(practices.id)).all()
	};
}

export function saveCategory(db: Db, f: FormData) {
	const values = { name: str(f, 'name'), color: str(f, 'color') };
	if (!paletteKeys.includes(values.color as never)) throw new InputError('Цвет только из палитры');
	const cid = id(f);
	if (cid) db.update(categories).set(values).where(eq(categories.id, cid)).run();
	else db.insert(categories).values({ ...values, sortOrder: nextOrder(db, categories) }).run();
}

export function saveGoal(db: Db, f: FormData) {
	const values = {
		title: str(f, 'title'),
		categoryId: need(id(f, 'categoryId'), 'категорию'),
		// #23: a formatted «Зачем» is a note document — the note's limit, checked again in richText
		direction: richText(str(f, 'direction', false, NOTE_MAX)),
		milestoneText: str(f, 'milestoneText', false),
		...goalImage(f),
		// 9.12.2026: the weekly mini-check; only the goal's screen sends it
		...(f.has('checkText') ? { checkText: str(f, 'checkText', false).trim().slice(0, 200) } : {}),
		// #30: a goal of growth or a sphere of life; the form may leave it out (then it does not change)
		...(f.get('kind') === 'area' || f.get('kind') === 'growth' ? { kind: f.get('kind') as 'growth' | 'area' } : {})
	};
	const gid = id(f);
	if (gid) db.update(goals).set(values).where(eq(goals.id, gid)).run();
	else db.insert(goals).values({ ...values, sortOrder: nextOrder(db, goals) }).run();
}

/** #23: «Зачем» may come as a note document (JSON); it is checked like a note and its links made safe. */
function richText(v: string): string {
	const t = v.trim();
	if (!t.startsWith('{')) return v;
	let d: unknown;
	try {
		d = JSON.parse(t);
	} catch {
		return v;
	}
	if (!isNoteDoc(d)) return v;
	const json = JSON.stringify(sanitizeLinks(d));
	if (json.length > NOTE_MAX) throw new InputError('Текст слишком длинный');
	return isEmptyNote(d) && !json.includes('"taskItem"') ? '' : json;
}

/**
 * Spec 013 A: the goal's picture. Left out of the form (the legacy screen) — unchanged. An icon must be one of
 * the app's set, an emoji at most a few characters, text 1–3 characters.
 */
function goalImage(f: FormData): { imageKind?: 'icon' | 'emoji' | 'text'; imageValue?: string } {
	const kind = f.get('imageKind');
	if (kind === null) return {};
	const value = String(f.get('imageValue') ?? '').trim();
	if (kind === 'icon') {
		if (!GOAL_ICON_NAMES.has(value)) throw new InputError('Такой иконки нет в наборе');
	} else if (kind === 'emoji') {
		if (!value || [...value].length > 8) throw new InputError('Одно эмодзи');
	} else if (kind === 'text') {
		if ([...value].length > 3) throw new InputError('Текст образа — до трёх символов');
	} else throw new InputError('Неверный образ');
	return { imageKind: kind, imageValue: value };
}

export function savePractice(db: Db, f: FormData) {
	const values = {
		title: str(f, 'title'),
		goalId: need(id(f, 'goalId'), 'цель'),
		formatId: id(f, 'formatId') ?? null,
		defaultDays: days(f),
		showNoteFull: f.get('showNoteFull') === 'on',
		checklistMarks: f.get('checklistMarks') === 'on',
		recommended: f.get('recommended') === 'on',
		unit: str(f, 'unit'),
		minDose: num(f, 'minDose'),
		normDose: num(f, 'normDose')
	};
	if (values.minDose > values.normDose) throw new InputError('Минимум не может быть больше нормы');
	// 9.12.2026: a counter — a tap adds this much; sent only by the practice's screen, so other forms keep it
	if (f.has('tapStep')) {
		const raw = String(f.get('tapStep') ?? '').trim().replace(',', '.');
		const step = raw ? Number(raw) : null;
		if (step !== null && !(step > 0 && step <= 1000)) throw new InputError('Шаг касания — число больше нуля');
		Object.assign(values, { tapStep: step });
	}
	// 19.12.2026: the week's target (150 мин); only the practice's screen sends it
	if (f.has('weekTarget')) {
		const raw = String(f.get('weekTarget') ?? '').trim().replace(',', '.');
		const t = raw ? Number(raw) : null;
		if (t !== null && !(t > 0 && t <= 100_000)) throw new InputError('Цель на неделю — число больше нуля');
		Object.assign(values, { weekTarget: t });
	}
	// 10.12.2026: «Сейчас работаю над» and «Якорь»; only the practice's screen sends them
	for (const k of ['edge', 'anchor'] as const) if (f.has(k)) Object.assign(values, { [k]: String(f.get(k) ?? '').trim().slice(0, 160) });
	const pid = id(f);
	if (pid) db.update(practices).set(values).where(eq(practices.id, pid)).run();
	else {
		const [{ m }] = db.select({ m: max(practices.sortOrder) }).from(practices).all();
		db.insert(practices).values({ ...values, sortOrder: (m ?? -1) + 1 }).run();
	}
}

/** Task 12: the «Рекомендовать» star, set from any screen. */
export function setRecommended(db: Db, f: FormData) {
	const pid = need(id(f), 'практику');
	const r = db.update(practices).set({ recommended: f.get('on') === 'on' }).where(eq(practices.id, pid)).run();
	if (!r.changes) throw new InputError('Практика не найдена');
}

export function saveFormat(db: Db, f: FormData) {
	const name = str(f, 'name');
	const fid = id(f);
	if (fid) db.update(formats).set({ name }).where(eq(formats.id, fid)).run();
	else {
		const [{ m }] = db.select({ m: max(formats.sortOrder) }).from(formats).all();
		db.insert(formats).values({ name, sortOrder: (m ?? -1) + 1 }).run();
	}
}

export function saveTemplate(db: Db, f: FormData) {
	const tid = need(id(f), 'шаблон');
	db.update(planTemplates).set({ name: str(f, 'name') }).where(eq(planTemplates.id, tid)).run();
}

export function savePlanLimit(db: Db, f: FormData) {
	const raw = String(f.get('limit') ?? '').trim();
	setPlanLimit(db, raw ? Number(raw) : null);
}

const tables = { category: categories, goal: goals, practice: practices, format: formats, template: planTemplates } as const;

/** Archive hides an item everywhere but keeps its history; restore brings it back. */
export function setArchived(db: Db, f: FormData, archived: boolean) {
	const kind = String(f.get('kind')) as keyof typeof tables;
	const t = tables[kind];
	if (!t) throw new InputError('Неизвестный тип');
	const rid = need(id(f), 'элемент');
	db.update(t)
		.set({ archivedAt: archived ? now() : null })
		.where(eq(t.id, rid))
		.run();
}

const ordered = { practice: practices, format: formats } as const;

/** Swaps a practice or a format with its active neighbour above (-1) or below (+1). */
export function moveItem(db: Db, f: FormData) {
	const t = ordered[(String(f.get('kind') ?? 'practice')) as keyof typeof ordered];
	if (!t) throw new InputError('Неизвестный тип');
	const rid = need(id(f), 'элемент');
	const dir = Number(f.get('dir')) < 0 ? -1 : 1;
	db.transaction((tx) => {
		// normalise so neighbours never share an order value
		const all = tx.select({ id: t.id, archivedAt: t.archivedAt }).from(t).orderBy(asc(t.sortOrder), asc(t.id)).all();
		all.forEach((r, n) => tx.update(t).set({ sortOrder: n }).where(eq(t.id, r.id)).run());
		const i = all.findIndex((r) => r.id === rid);
		if (i < 0 || all[i].archivedAt) return;
		let j = i + dir;
		while (j >= 0 && j < all.length && all[j].archivedAt) j += dir;
		if (j < 0 || j >= all.length) return;
		tx.update(t).set({ sortOrder: j }).where(eq(t.id, all[i].id)).run();
		tx.update(t).set({ sortOrder: i }).where(eq(t.id, all[j].id)).run();
	});
}

type Ordered = typeof practices | typeof goals | typeof categories | typeof formats | typeof planTemplates | typeof skillTabs;
const orderedTables: Record<string, Ordered> = {
	practice: practices,
	goal: goals,
	category: categories,
	format: formats,
	template: planTemplates,
	skillTab: skillTabs
};

export function nextOrder(db: Db, t: Ordered): number {
	const [{ m }] = db.select({ m: max(t.sortOrder) }).from(t).all();
	return (m ?? -1) + 1;
}

/**
 * Spec 007 B — the order from a drag. The given ids come first in that order; any others
 * (archived, not on screen) keep their relative order after them.
 */
export function setOrder(db: Db, kind: string, ids: number[]) {
	const t = orderedTables[kind];
	if (!t) throw new InputError('Неизвестный тип');
	if (!Array.isArray(ids) || !ids.every((x) => Number.isInteger(x))) throw new InputError('Неверный порядок');
	const all = db.select({ id: t.id }).from(t).orderBy(asc(t.sortOrder), asc(t.id)).all();
	const known = new Set(all.map((r) => r.id));
	const given = [...new Set(ids)].filter((x) => known.has(x));
	const rest = all.map((r) => r.id).filter((x) => !given.includes(x));
	db.transaction((tx) => {
		[...given, ...rest].forEach((rid, n) => tx.update(t).set({ sortOrder: n }).where(eq(t.id, rid)).run());
	});
}

/** «Порядок» on Today (#9): the practices' order. */
export const setPracticeOrder = (db: Db, ids: number[]) => setOrder(db, 'practice', ids);

// ── Spec 007 C: the settings tree ──────────────────────────────────────────

/** «+ Практика» at the end of a goal: created at once, then edited on its own screen. */
export function createPractice(db: Db, goalId: number): number {
	if (!db.select({ id: goals.id }).from(goals).where(eq(goals.id, goalId)).get()) throw new InputError('Цель не найдена');
	const [p] = db
		.insert(practices)
		.values({ goalId, title: 'Новая практика', unit: 'мин', minDose: 5, normDose: 15, sortOrder: nextOrder(db, practices) })
		.returning()
		.all();
	return p.id;
}

/** «+ Цель» at the end of a category. */
export function createGoal(db: Db, categoryId: number): number {
	if (!db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).get())
		throw new InputError('Категория не найдена');
	const [g] = db.insert(goals).values({ title: 'Новая цель', categoryId, sortOrder: nextOrder(db, goals) }).returning().all();
	return g.id;
}

/**
 * A drop in the tree: the item may change its parent, and the whole order shown on screen is
 * saved at once — practices in tree order (the same order Today uses), goals in tree order.
 */
export function applyTreeDrop(
	db: Db,
	drop: { practiceGoal?: { id: number; goalId: number }; goalCategory?: { id: number; categoryId: number }; practiceOrder?: number[]; goalOrder?: number[] }
) {
	db.transaction((tx) => {
		const t = tx as unknown as Db;
		if (drop.practiceGoal) {
			const { id, goalId } = drop.practiceGoal;
			if (!Number.isInteger(id) || !Number.isInteger(goalId)) throw new InputError('Неверный перенос');
			if (!t.select({ id: goals.id }).from(goals).where(eq(goals.id, goalId)).get()) throw new InputError('Цель не найдена');
			t.update(practices).set({ goalId }).where(eq(practices.id, id)).run();
		}
		if (drop.goalCategory) {
			const { id, categoryId } = drop.goalCategory;
			if (!Number.isInteger(id) || !Number.isInteger(categoryId)) throw new InputError('Неверный перенос');
			if (!t.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).get())
				throw new InputError('Категория не найдена');
			t.update(goals).set({ categoryId }).where(eq(goals.id, id)).run();
		}
		if (drop.practiceOrder) setOrder(t, 'practice', drop.practiceOrder);
		if (drop.goalOrder) setOrder(t, 'goal', drop.goalOrder);
	});
}

/**
 * #22 — «Привязать существующую»: the practice moves to this goal with its marks, notes and plan.
 * Its place in the common order stays.
 */
export function attachPractice(db: Db, practiceId: number, goalId: number) {
	const p = db.select().from(practices).where(eq(practices.id, practiceId)).get();
	if (!p || p.archivedAt) throw new InputError('Практика не найдена');
	const g = db.select().from(goals).where(eq(goals.id, goalId)).get();
	if (!g || g.archivedAt) throw new InputError('Цель не найдена');
	db.update(practices).set({ goalId }).where(eq(practices.id, practiceId)).run();
}
