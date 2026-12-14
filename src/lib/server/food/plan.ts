import { and, eq, inArray } from 'drizzle-orm';
import type { DateStr } from '../../dates.js';
import { isMeal, NUTRIENT_KEYS, scale, sum, type Meal, type Nutrients } from '../../food.js';
import { DAY_SLOTS, type DayType, type DishView, type PlanDay, type PlanMealView, type SwapOption } from '../../plan.js';
import { LINE } from '../../redlines.js';
import { setting } from '../appSettings.js';
import type { Db } from '../db.js';
import { foodLog, planMeals } from '../schema.js';
import { InputError } from '../settings.js';
import { catalogFood, everyday } from './catalog.js';
import { addEntry } from './diary.js';
import { DAY_TYPES, DISHES, ITEM_NAME, WEEK_TEMPLATE, type DishSeed } from './dishes.js';
import { linesReader } from './lines.js';

/**
 * Spec 014, step 3: the dishes and the program's day. A dish is resolved once against the catalog (its nutrients
 * from the grams); the day takes the week's template by the weekday, a row of `plan_meals` where it went otherwise.
 */

interface Resolved {
	seed: DishSeed;
	items: { ref: string; name: string; grams: number }[];
	n: Nutrients;
}
let cache: Map<string, Resolved> | null = null;

/** every dish against the catalog; a food the catalog does not know is an error of the seed (the tests catch it) */
export function resolvedDishes(): Map<string, Resolved> {
	if (cache) return cache;
	const byName = new Map(everyday().map((f) => [f.name, f]));
	const m = new Map<string, Resolved>();
	for (const seed of DISHES) {
		const items = seed.items.map(([food, grams]) => {
			const f = food.includes(':') ? catalogFood(food) : byName.get(food);
			if (!f) throw new Error(`dish ${seed.code}: no food «${food}» in the catalog`);
			return { ref: f.ref, name: ITEM_NAME[food] ?? (f.everyday ? f.name : (f.sub ?? f.name)), grams, per100: f.per100 };
		});
		const n = sum(items.map((i) => scale(i.per100, i.grams)));
		for (const k of NUTRIENT_KEYS) if (n[k] !== null) n[k] = Math.round(n[k]! * 10) / 10;
		m.set(seed.code, { seed, items: items.map(({ per100: _, ...i }) => i), n });
	}
	return (cache = m);
}

function dishView(code: string, lines: ReturnType<typeof linesReader>): DishView {
	const r = resolvedDishes().get(code);
	if (!r) throw new InputError('Нет такого блюда');
	return {
		code,
		slot: r.seed.slot,
		name: r.seed.name,
		place: r.seed.place,
		note: r.seed.note ?? null,
		items: r.items.map((i) => ({ ...i, lines: lines(i.ref).filter((t) => LINE[t]!.group !== 'D') })),
		n: r.n
	};
}

const weekday = (date: DateStr) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const dayTypeOf = (date: DateStr): DayType => DAY_TYPES[weekday(date)];
const templateOf = (date: DateStr, slot: Meal) => WEEK_TEMPLATE[weekday(date)][slot];

export function planDay(db: Db, date: DateStr): PlanDay {
	const lines = linesReader(db);
	const rows = db.select().from(planMeals).where(eq(planMeals.date, date)).all();
	const freeKcal = setting(db, 'food.free_meal');
	const meals: PlanMealView[] = DAY_SLOTS.map((slot) => {
		const row = rows.find((r) => r.slot === slot);
		const code = row ? row.dish : templateOf(date, slot);
		return { slot, dish: code ? dishView(code, lines) : null, status: row?.status ?? 'planned', fromCode: row?.fromDish ?? null };
	});
	const planKcal = Math.round(meals.reduce((n, m) => n + (m.dish ? (m.dish.n.kcal ?? 0) : freeKcal), 0));
	return { date, type: dayTypeOf(date), meals, planKcal, freeKcal };
}

/**
 * «Заменить»: dishes of the same meal (lunch: of the day's place — the office's on an office day), within ± the
 * registry's share of calories, the nearest first; at least two, so there is always a choice.
 */
export function swapOptions(db: Db, date: DateStr, slot: unknown): SwapOption[] {
	if (!isMeal(slot)) throw new InputError('Нет такого приёма');
	const day = planDay(db, date);
	const meal = day.meals.find((m) => m.slot === slot)!;
	const ctx = day.type === 'office' ? 'office' : 'home';
	const base = meal.dish ? (meal.dish.n.kcal ?? 0) : day.freeKcal;
	const share = setting(db, 'food.swap_kcal') / 100;
	const lines = linesReader(db);
	const all = DISHES.filter((d) => d.slot === slot && d.code !== meal.dish?.code && (slot !== 'lunch' || d.place === ctx || d.place === 'any'))
		.map((d) => dishView(d.code, lines))
		.map((dish) => ({ dish, diff: Math.round((dish.n.kcal ?? 0) - base) }))
		.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
	const close = all.filter((o) => Math.abs(o.diff) <= base * share).slice(0, 3);
	return close.length >= 2 ? close : all.slice(0, 2);
}

function rowOf(db: Db, date: DateStr, slot: Meal) {
	return db
		.select()
		.from(planMeals)
		.where(and(eq(planMeals.date, date), eq(planMeals.slot, slot)))
		.get();
}
function put(db: Db, date: DateStr, slot: Meal, v: { dish: string | null; status: 'planned' | 'eaten' | 'swapped'; fromDish: string | null; entryIds: number[] }) {
	const set = { ...v, entryIds: JSON.stringify(v.entryIds), updatedAt: new Date().toISOString() };
	db.insert(planMeals)
		.values({ date, slot, ...set })
		.onConflictDoUpdate({ target: [planMeals.date, planMeals.slot], set })
		.run();
}

/**
 * «Съел по плану» (or an alternative of «Заменить», `code`): the dish's foods go to the journal with their grams in
 * one tap; the meal is eaten. Grams are corrected in «Питании», as any entry.
 */
export function eatPlanned(db: Db, date: DateStr, slot: unknown, code?: unknown): number[] {
	if (!isMeal(slot)) throw new InputError('Нет такого приёма');
	const meal = planDay(db, date).meals.find((m) => m.slot === slot)!;
	if (meal.status === 'eaten') throw new InputError('Этот приём уже записан');
	const dishCode = typeof code === 'string' && code ? code : meal.dish?.code;
	if (!dishCode) throw new InputError('Свободный приём: запишите, что съели, в «Питании»');
	const r = resolvedDishes().get(dishCode);
	if (!r || r.seed.slot !== slot) throw new InputError('Это блюдо другого приёма');
	const template = templateOf(date, slot);
	return db.transaction(() => {
		const ids = r.items.map((i) => addEntry(db, { date, meal: slot, ref: i.ref, amount: i.grams, portion: '' }));
		put(db, date, slot, { dish: dishCode, status: 'eaten', fromDish: dishCode !== template ? template : null, entryIds: ids });
		return ids;
	});
}

/** «Съел другое»: the meal is marked as swapped; what was eaten is written in «Питании» as always */
export function ateOther(db: Db, date: DateStr, slot: unknown) {
	if (!isMeal(slot)) throw new InputError('Нет такого приёма');
	const meal = planDay(db, date).meals.find((m) => m.slot === slot)!;
	if (meal.status === 'eaten') throw new InputError('Этот приём уже записан по плану — сначала отмените');
	put(db, date, slot, { dish: meal.dish?.code ?? null, status: 'swapped', fromDish: null, entryIds: [] });
}

/** back to the plan: the entries «Съел по плану» wrote are taken out of the journal (those still there) */
export function undoMeal(db: Db, date: DateStr, slot: unknown) {
	if (!isMeal(slot)) throw new InputError('Нет такого приёма');
	const row = rowOf(db, date, slot);
	if (!row) return;
	let ids: number[] = [];
	try {
		ids = (JSON.parse(row.entryIds) as unknown[]).filter((x): x is number => typeof x === 'number');
	} catch {
		ids = [];
	}
	db.transaction(() => {
		if (ids.length) db.delete(foodLog).where(and(inArray(foodLog.id, ids), eq(foodLog.date, date))).run();
		db.delete(planMeals).where(eq(planMeals.id, row.id)).run();
	});
}

