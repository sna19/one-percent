import { and, asc, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { addDays, isDateStr, weekDays, weekStart, type DateStr } from '../../dates.js';
import {
	DEFAULT_PROFILE,
	empty,
	isMeal,
	MEALS,
	NUTRIENT_KEYS,
	per100Of,
	scale,
	sum,
	tagsOf,
	targetsOf,
	tdeeFromData,
	trendOf,
	trendOn,
	weeklyRate,
	type Body,
	type DayData,
	type AdviceGoal,
	type Entry,
	type FoodKind,
	type FoodView,
	type Meal,
	type Nutrients,
	type Portion,
	type Profile,
	type QuickFood,
	type Recent,
	type TrendPoint
} from '../../food.js';
import { setting } from '../appSettings.js';
import type { Db } from '../db.js';
import { bodyWeights, customFoods, foodFavorites, foodLog, foodProfile } from '../schema.js';
import { InputError } from '../settings.js';
import { catalogFood, everyday, norm, searchCatalog } from './catalog.js';
import { adviceOf, type AdviceInput } from './advice.js';
import { kitchenCloseOf } from './scenario.js';
import { linesReader } from './lines.js';

const nutrientsOf = (r: Record<string, unknown>): Nutrients => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, (r[k] as number | null) ?? null])) as Nutrients;

type CustomRow = typeof customFoods.$inferSelect;
const customView = (r: CustomRow): FoodView => {
	const per100 = nutrientsOf(r);
	const kind: FoodKind = r.unit === 'ml' ? 'drink' : null;
	return {
		ref: `custom:${r.id}`,
		name: r.name,
		sub: r.brand,
		group: 'Мои продукты',
		unit: r.unit,
		per100,
		portions: JSON.parse(r.portions) as Portion[],
		source: 'custom',
		kind,
		tags: tagsOf(per100, kind)
	};
};

/** a food as the screens see it; `lines` — a reader of the red lines, when a list has one */
export function foodOf(db: Db, ref: string, lines = linesReader(db)): FoodView | null {
	if (ref.startsWith('custom:')) {
		const r = db.select().from(customFoods).where(eq(customFoods.id, Number(ref.slice(7)))).get();
		return r ? { ...customView(r), lines: lines(ref) } : null;
	}
	const f = catalogFood(ref);
	return f
		? { ref: f.ref, name: f.name, sub: f.sub, group: f.group, unit: 'g', per100: f.per100, portions: f.portions, source: f.source, kind: f.kind, tags: tagsOf(f.per100, f.kind), lines: lines(ref) }
		: null;
}

/** an entry's marks: by its own nutrients (a snapshot), the kind of its food (a drink, a vegetable) if still known */
function entryTags(db: Db, e: Nutrients & { ref: string; grams: number | null }, kinds: Map<string, FoodKind>) {
	const n = per100Of(e);
	if (!n) return [];
	if (!kinds.has(e.ref)) kinds.set(e.ref, e.ref === 'quick' ? null : (foodOf(db, e.ref)?.kind ?? null));
	return tagsOf(n, kinds.get(e.ref));
}

/** the owner's foods first (by name), then the catalog */
export function searchFoods(db: Db, q: string): FoodView[] {
	const words = norm(q).split(' ').filter(Boolean);
	if (!words.length) return [];
	const own = db
		.select()
		.from(customFoods)
		.where(isNull(customFoods.archivedAt))
		.all()
		.filter((r) => {
			const hay = norm(`${r.name} ${r.brand ?? ''} ${r.barcode ?? ''}`);
			return words.every((w) => hay.includes(w));
		})
		.map(customView);
	const lines = linesReader(db);
	return [...own.map((f) => ({ ...f, lines: lines(f.ref) })), ...searchCatalog(q, 40).map((f) => foodOf(db, f.ref, lines)!)];
}

/** the everyday foods with Russian names, in the catalog's order of groups: what the picker shows before a word is typed */
export function everydayFoods(db: Db): FoodView[] {
	const lines = linesReader(db);
	return everyday().map((f) => foodOf(db, f.ref, lines)!);
}

export function customList(db: Db): FoodView[] {
	const lines = linesReader(db);
	return db
		.select()
		.from(customFoods)
		.where(isNull(customFoods.archivedAt))
		.orderBy(asc(customFoods.name))
		.all()
		.map((r) => ({ ...customView(r), lines: lines(`custom:${r.id}`) }));
}

// ── the profile ──────────────────────────────────────────────────────────────────────────────────

export function profileOf(db: Db): Profile {
	const r = db.select().from(foodProfile).where(eq(foodProfile.id, 1)).get();
	if (!r) return { ...DEFAULT_PROFILE };
	const { id: _, updatedAt: __, ...p } = r;
	return p;
}

export function saveProfile(db: Db, b: Record<string, unknown>) {
	const num = (k: string, lo: number, hi: number, int = false): number | null => {
		const v = b[k];
		if (v === null || v === undefined || v === '') return null;
		const n = Number(v);
		if (!Number.isFinite(n) || n < lo || n > hi || (int && !Number.isInteger(n))) throw new InputError(`Неверное значение: ${k}`);
		return n;
	};
	const p: Profile = {
		sex: b.sex === 'm' || b.sex === 'f' ? b.sex : null,
		birthYear: num('birthYear', 1920, new Date().getFullYear() - 14, true),
		heightCm: num('heightCm', 120, 230),
		activity: num('activity', 1.1, 2) ?? DEFAULT_PROFILE.activity,
		goalKg: num('goalKg', 35, 300),
		paceKg: num('paceKg', 0, 1) ?? DEFAULT_PROFILE.paceKg,
		proteinPerKg: num('proteinPerKg', 0.8, 2.5) ?? DEFAULT_PROFILE.proteinPerKg,
		sodiumMg: num('sodiumMg', 1000, 4000, true) ?? DEFAULT_PROFILE.sodiumMg,
		kcalOverride: num('kcalOverride', 1000, 5000, true)
	};
	db.insert(foodProfile)
		.values({ id: 1, ...p })
		.onConflictDoUpdate({ target: foodProfile.id, set: { ...p, updatedAt: new Date().toISOString() } })
		.run();
}

// ── the diary ────────────────────────────────────────────────────────────────────────────────────

function amountOf(v: unknown): number {
	const n = Number(v);
	if (!Number.isFinite(n) || n <= 0 || n > 5000) throw new InputError('Количество — число больше нуля');
	return Math.round(n * 100) / 100;
}
/** grams of `amount` of this portion; '' — the amount is in grams */
function gramsOf(f: FoodView, amount: number, portion: string): number {
	if (!portion) return amount;
	const p = f.portions.find((x) => x.label === portion);
	if (!p) throw new InputError('Нет такой порции');
	return Math.round(amount * p.grams * 10) / 10;
}
const row = (n: Nutrients) => ({ ...n, kcal: Math.round(n.kcal ?? 0) });

export function addEntry(db: Db, b: { date?: unknown; meal?: unknown; ref?: unknown; amount?: unknown; portion?: unknown }): number {
	if (!isDateStr(b.date)) throw new InputError('Неверная дата');
	if (!isMeal(b.meal)) throw new InputError('Приём пищи: завтрак, обед, ужин или перекус');
	const f = typeof b.ref === 'string' ? foodOf(db, b.ref) : null;
	if (!f) throw new InputError('Продукт не найден');
	const amount = amountOf(b.amount);
	const portion = typeof b.portion === 'string' ? b.portion : '';
	const grams = gramsOf(f, amount, portion);
	return db
		.insert(foodLog)
		.values({ date: b.date, meal: b.meal, ref: f.ref, name: f.name, amount, portion, grams, ...row(scale(f.per100, grams)) })
		.returning({ id: foodLog.id })
		.get().id;
}

/** calories (and, if known, protein, fat, carbs) without a food: a restaurant, a guess */
export function quickAdd(db: Db, b: { date?: unknown; meal?: unknown; kcal?: unknown; p?: unknown; f?: unknown; c?: unknown; name?: unknown }): number {
	if (!isDateStr(b.date)) throw new InputError('Неверная дата');
	if (!isMeal(b.meal)) throw new InputError('Приём пищи: завтрак, обед, ужин или перекус');
	const kcal = Number(b.kcal);
	if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 10000) throw new InputError('Калории — число больше нуля');
	const g = (v: unknown) => (v === null || v === undefined || v === '' ? null : Math.max(0, Math.round(Number(v) * 10) / 10) || null);
	const n = { ...empty(), kcal: Math.round(kcal), p: g(b.p), f: g(b.f), c: g(b.c) };
	const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 80) : 'Быстрая запись';
	return db
		.insert(foodLog)
		.values({ date: b.date, meal: b.meal, ref: 'quick', name, amount: 1, portion: '', grams: null, ...row(n) })
		.returning({ id: foodLog.id })
		.get().id;
}

/** a new amount, portion or meal: the entry's own nutrients are scaled — a food changed since does not change it */
export function updateEntry(db: Db, id: unknown, b: { amount?: unknown; portion?: unknown; meal?: unknown; kcal?: unknown }) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	const e = db.select().from(foodLog).where(eq(foodLog.id, id as number)).get();
	if (!e) throw new InputError('Запись не найдена');
	const set: Partial<typeof foodLog.$inferInsert> = {};
	if (b.meal !== undefined) {
		if (!isMeal(b.meal)) throw new InputError('Приём пищи: завтрак, обед, ужин или перекус');
		set.meal = b.meal;
	}
	if (e.ref === 'quick' && b.kcal !== undefined) {
		const kcal = Number(b.kcal);
		if (!Number.isFinite(kcal) || kcal <= 0) throw new InputError('Калории — число больше нуля');
		set.kcal = Math.round(kcal);
	} else if (b.amount !== undefined && e.grams) {
		const amount = amountOf(b.amount);
		const portion = typeof b.portion === 'string' ? b.portion : e.portion;
		// the grams of a portion: from the food if it is still there, else from the entry itself
		const f = foodOf(db, e.ref);
		const per = portion === e.portion && e.portion ? e.grams / e.amount : portion ? (f?.portions.find((x) => x.label === portion)?.grams ?? null) : 1;
		if (per === null) throw new InputError('Нет такой порции');
		const grams = Math.round(amount * per * 10) / 10;
		const per100 = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, e[k] === null ? null : (e[k]! / e.grams!) * 100])) as Nutrients;
		Object.assign(set, { amount, portion, grams, ...row(scale(per100, grams)) });
	}
	if (Object.keys(set).length) db.update(foodLog).set(set).where(eq(foodLog.id, e.id)).run();
}

export function deleteEntry(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	db.delete(foodLog).where(eq(foodLog.id, id as number)).run();
}

/** «Как вчера»: a meal of one day written again on another (all meals when `meal` is not given) */
export function copyMeal(db: Db, from: unknown, to: unknown, meal?: unknown): number {
	if (!isDateStr(from) || !isDateStr(to)) throw new InputError('Неверная дата');
	if (meal !== undefined && meal !== null && !isMeal(meal)) throw new InputError('Неверный приём пищи');
	const list = db
		.select()
		.from(foodLog)
		.where(meal ? and(eq(foodLog.date, from), eq(foodLog.meal, meal as Meal)) : eq(foodLog.date, from))
		.orderBy(asc(foodLog.id))
		.all();
	db.transaction((tx) => {
		for (const { id: _, createdAt: __, ...e } of list) tx.insert(foodLog).values({ ...e, date: to }).run();
	});
	return list.length;
}

export function entriesOf(db: Db, date: DateStr): Entry[] {
	const kinds = new Map<string, FoodKind>();
	const lines = linesReader(db);
	return db
		.select()
		.from(foodLog)
		.where(eq(foodLog.date, date))
		.orderBy(asc(foodLog.id))
		.all()
		.map(({ createdAt, ...e }) => ({ ...e, tags: entryTags(db, e, kinds), lines: lines(e.ref, e.name), at: createdAt }));
}

/** the foods eaten in the last 90 days, the most frequent first, each as it was eaten last */
export function recentFoods(db: Db, today: DateStr, limit = 30): Recent[] {
	const rows = db
		.select()
		.from(foodLog)
		.where(gte(foodLog.date, addDays(today, -90)))
		.orderBy(desc(foodLog.date), desc(foodLog.id))
		.all()
		.filter((e) => e.ref !== 'quick');
	const m = new Map<string, Recent & { e: (typeof rows)[number] }>();
	for (const e of rows) {
		const key = `${e.ref}|${e.name}`;
		const x = m.get(key);
		if (x) x.times++;
		else m.set(key, { ref: e.ref, name: e.name, amount: e.amount, portion: e.portion, grams: e.grams, kcal: e.kcal, meal: e.meal, times: 1, tags: [], e });
	}
	const kinds = new Map<string, FoodKind>();
	const lines = linesReader(db);
	return [...m.values()]
		.sort((a, b) => b.times - a.times)
		.slice(0, limit)
		.map(({ e, ...r }) => ({ ...r, tags: entryTags(db, e, kinds), lines: lines(r.ref, r.name) }));
}

// ── the favourites (owner 10.12.2026: «пометить избранные продукты… они будут помечены звёздочкой и появляться первыми») ──

export const favoriteRefs = (db: Db): string[] =>
	db.select({ ref: foodFavorites.ref }).from(foodFavorites).orderBy(asc(foodFavorites.createdAt)).all().map((r) => r.ref);

/** a food starred or not: one known to the bank or the owner's own; a quick entry has no food to star */
export function setFavorite(db: Db, ref: unknown, on: unknown) {
	if (typeof ref !== 'string' || ref === 'quick' || !foodOf(db, ref)) throw new InputError('Нет такого продукта');
	if (on === false) db.delete(foodFavorites).where(eq(foodFavorites.ref, ref)).run();
	else db.insert(foodFavorites).values({ ref }).onConflictDoNothing().run();
}

/**
 * The favourites as «Недавние» shows them: each as it was eaten last (so «+» writes it as last time), or — never
 * eaten — its usual portion; the most eaten in 90 days first, then the rest in the order they were starred.
 */
export function favoriteFoods(db: Db, today: DateStr): Recent[] {
	const kinds = new Map<string, FoodKind>();
	const lines = linesReader(db);
	const out: Recent[] = [];
	for (const ref of favoriteRefs(db)) {
		const e = db.select().from(foodLog).where(eq(foodLog.ref, ref)).orderBy(desc(foodLog.date), desc(foodLog.id)).get();
		const times = db
			.select({ n: sql<number>`count(*)` })
			.from(foodLog)
			.where(and(eq(foodLog.ref, ref), gte(foodLog.date, addDays(today, -90))))
			.get()!.n;
		if (e) {
			out.push({ ref, name: e.name, amount: e.amount, portion: e.portion, grams: e.grams, kcal: e.kcal, meal: e.meal, times, tags: entryTags(db, e, kinds), lines: lines(ref, e.name) });
			continue;
		}
		const f = foodOf(db, ref, lines);
		if (!f) continue;
		const p = f.portions[0];
		const grams = p?.grams ?? 100;
		out.push({ ref, name: f.name, amount: p ? 1 : 100, portion: p?.label ?? '', grams: p ? grams : null, kcal: Math.round(((f.per100.kcal ?? 0) * grams) / 100), meal: 'snack', times: 0, tags: f.tags, lines: f.lines });
	}
	return out.map((r, i) => ({ r, i })).sort((a, b) => b.r.times - a.r.times || a.i - b.i).map((x) => x.r);
}

/**
 * One tap, no search (owner 9.12.2026: «быструю возможность добавления овощей… Иначе все время искать — жестко»):
 * the salad, the cooked vegetables, a fruit — they move potassium and fibre — and the dressing apart, since a spoon of
 * oil is 120 kcal and the salt of a salad is salt. [everyday name, chip word, portion, icon]
 */
const QUICK: [string, string, string, QuickFood['icon']][] = [
	['Салат израильский', 'Салат', 'тарелка', 'salad'],
	['Овощи тушёные', 'Овощи', 'порция', 'carrot'],
	['Фрукт', 'Фрукт', 'шт', 'apple'],
	['Масло оливковое', 'Масло', 'ст. ложка', 'droplet'],
	['Соль', 'Соль', 'щепотка', 'sparkle']
];
export function quickFoods(): QuickFood[] {
	const by = new Map(everyday().map((f) => [f.name, f]));
	return QUICK.flatMap(([name, label, portion, icon]) => {
		const f = by.get(name);
		const p = f?.portions.find((x) => x.label === portion);
		if (!f || !p) return [];
		return [{ ref: f.ref, label, icon, name, amount: 1, portion, grams: p.grams, kcal: Math.round(((f.per100.kcal ?? 0) * p.grams) / 100) }];
	});
}

/** the everyday foods that are vegetables or fruit */
let produce: Set<string> | null = null;
export function produceG(entries: Entry[]): number {
	produce ??= new Set(everyday().filter((f) => f.group === 'Овощи' || f.group === 'Фрукты и ягоды').map((f) => f.ref));
	return Math.round(entries.reduce((n, e) => n + (produce!.has(e.ref) ? (e.grams ?? 0) : 0), 0));
}

// ── custom foods ─────────────────────────────────────────────────────────────────────────────────

/** a food from a label: per 100 g; salt may come as salt (g) — it is kept as sodium */
export function saveCustom(db: Db, b: Record<string, unknown>): number {
	const name = typeof b.name === 'string' ? b.name.trim() : '';
	if (!name || name.length > 80) throw new InputError('Название — от 1 до 80 знаков');
	const n = empty();
	for (const k of NUTRIENT_KEYS) {
		const v = b[k];
		if (v === null || v === undefined || v === '') continue;
		const x = Number(v);
		if (!Number.isFinite(x) || x < 0 || x > (k === 'kcal' ? 900 : k === 'na' || k === 'k' || k === 'ca' ? 40000 : 1000)) throw new InputError(`Неверное значение: ${k}`);
		n[k] = x;
	}
	if (b.salt !== undefined && b.salt !== null && b.salt !== '' && n.na === null) {
		const s = Number(b.salt);
		if (!Number.isFinite(s) || s < 0 || s > 100) throw new InputError('Соль — граммы на 100 г');
		n.na = Math.round((s * 1000) / 2.54);
	}
	if (n.kcal === null) {
		if (n.p === null && n.f === null && n.c === null) throw new InputError('Нужны калории на 100 г');
		n.kcal = Math.round((n.p ?? 0) * 4 + (n.f ?? 0) * 9 + (n.c ?? 0) * 4);
	}
	const portions = (Array.isArray(b.portions) ? b.portions : [])
		.map((p: { label?: unknown; grams?: unknown }) => ({ label: String(p?.label ?? '').trim().slice(0, 30), grams: Number(p?.grams) }))
		.filter((p) => p.label && Number.isFinite(p.grams) && p.grams > 0 && p.grams <= 5000);
	const values = {
		name,
		brand: typeof b.brand === 'string' && b.brand.trim() ? b.brand.trim().slice(0, 60) : null,
		barcode: typeof b.barcode === 'string' && /^\d{6,14}$/.test(b.barcode.trim()) ? b.barcode.trim() : null,
		unit: b.unit === 'ml' ? ('ml' as const) : ('g' as const),
		...n,
		kcal: n.kcal,
		portions: JSON.stringify(portions)
	};
	if (b.id !== undefined && b.id !== null) {
		const id = Number(b.id);
		const changes = db.update(customFoods).set(values).where(eq(customFoods.id, id)).run().changes;
		if (!changes) throw new InputError('Продукт не найден');
		return id;
	}
	return db.insert(customFoods).values(values).returning({ id: customFoods.id }).get().id;
}

export function archiveCustom(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	db.update(customFoods)
		.set({ archivedAt: new Date().toISOString() })
		.where(eq(customFoods.id, id as number))
		.run();
}

// ── weight ───────────────────────────────────────────────────────────────────────────────────────

export function setWeight(db: Db, date: unknown, kg: unknown) {
	if (!isDateStr(date)) throw new InputError('Неверная дата');
	if (kg === null || kg === '') return void db.delete(bodyWeights).where(eq(bodyWeights.date, date)).run();
	const x = Number(kg);
	if (!Number.isFinite(x) || x < 30 || x > 350) throw new InputError('Вес — от 30 до 350 кг');
	const v = Math.round(x * 10) / 10;
	db.insert(bodyWeights).values({ date, kg: v }).onConflictDoUpdate({ target: bodyWeights.date, set: { kg: v } }).run();
}

export function weights(db: Db): TrendPoint[] {
	return trendOf(db.select({ date: bodyWeights.date, kg: bodyWeights.kg }).from(bodyWeights).orderBy(asc(bodyWeights.date)).all());
}

/** calories a day, the days with something written */
export function intakeByDay(db: Db, from: DateStr): { date: DateStr; kcal: number }[] {
	return db
		.select({ date: foodLog.date, kcal: sql<number>`sum(${foodLog.kcal})` })
		.from(foodLog)
		.where(gte(foodLog.date, from))
		.groupBy(foodLog.date)
		.orderBy(asc(foodLog.date))
		.all();
}

// ── what the screens get ─────────────────────────────────────────────────────────────────────────

export function bodyOf(db: Db, date: DateStr, today: DateStr): Body & { points: TrendPoint[] } {
	const profile = profileOf(db);
	const points = weights(db);
	const trendKg = trendOn(points, date);
	const tdeeData = tdeeFromData(intakeByDay(db, addDays(today, -60)), points, today);
	return {
		profile,
		targets: targetsOf(profile, trendKg ?? points.at(-1)?.kg ?? null, Number(today.slice(0, 4)), tdeeData?.tdee ?? null, {
			fib: setting(db, 'food.fiber'),
			k: setting(db, 'food.potassium')
		}),
		trendKg,
		dayKg: points.find((p) => p.date === date)?.kg ?? null,
		weeklyKg: weeklyRate(points, today),
		tdeeData,
		points
	};
}

/** what «Что съесть» needs of a day */
function adviceInput(db: Db, date: DateStr, today: DateStr, hour: number, entries = entriesOf(db, date), recent = recentFoods(db, today)): AdviceInput {
	const week = db
		.select({ date: foodLog.date, ref: foodLog.ref, name: foodLog.name })
		.from(foodLog)
		.where(and(gte(foodLog.date, addDays(date, -6)), lte(foodLog.date, date)))
		.all();
	return { date, today, hour, entries, totals: sum(entries), produceG: produceG(entries), targets: bodyOf(db, date, today).targets, recent, foodOf: (ref) => foodOf(db, ref), week };
}

/** «Что съесть» for a goal: the sheet's list */
export const adviceFor = (db: Db, date: DateStr, today: DateStr, hour: number, goal: AdviceGoal, limit = 12) =>
	adviceOf(db, adviceInput(db, date, today, hour), goal, limit);

/** `hour` — the phone's hour: with it, today gets «Что съесть сейчас» */
export function dayData(db: Db, date: DateStr, today: DateStr, hour: number | null = null): DayData {
	const entries = entriesOf(db, date);
	const { points: _, ...body } = bodyOf(db, date, today);
	const recent = recentFoods(db, today);
	return {
		date,
		entries,
		totals: sum(entries),
		produceG: produceG(entries),
		body,
		recent,
		favorites: favoriteFoods(db, today),
		quick: quickFoods(),
		custom: customList(db),
		advice: hour !== null && date === today ? adviceOf(db, adviceInput(db, date, today, hour, entries, recent), 'now', 3) : null,
		week: weekOf(db, date),
		kitchenClose: kitchenCloseOf(db, date)
	};
}

/** the week of a day, Sunday to Saturday: each day's calories, null where nothing is written — for the strip of days */
export function weekOf(db: Db, date: DateStr): DayData['week'] {
	const days = weekDays(weekStart(date));
	const rows = db
		.select({ date: foodLog.date, kcal: sql<number>`sum(${foodLog.kcal})` })
		.from(foodLog)
		.where(and(gte(foodLog.date, days[0]), lte(foodLog.date, days[6])))
		.groupBy(foodLog.date)
		.all();
	const m = new Map(rows.map((r) => [r.date, Math.round(r.kcal)]));
	return days.map((d) => ({ date: d, kcal: m.get(d) ?? null }));
}
