import { and, count, eq, gte, inArray, lte } from 'drizzle-orm';
import { addDays, weekDays, weekStart, type DateStr } from '../../dates.js';
import { isMeal, NUTRIENT_KEYS, scale, sum, type Meal, type Nutrients } from '../../food.js';
import { DAY_SLOTS, type DayScenario, type DayType, type DishView, type MealNote, type PlanDay, type PlanMealView, type SwapOption, type WeekView } from '../../plan.js';
import { LINE } from '../../redlines.js';
import { setting, settingStr } from '../appSettings.js';
import type { Db } from '../db.js';
import { foodLog, planMeals, planWeeks } from '../schema.js';
import { InputError } from '../settings.js';
import { catalogFood, everyday } from './catalog.js';
import { addEntry } from './diary.js';
import { DAY_TYPES, DISHES, ITEM_NAME, WEEK_TEMPLATE, type DishSeed } from './dishes.js';
import { linesReader } from './lines.js';
import { candidates, generate, weekWarnings, type Cell, type GenDish, type WeekRules } from './week.js';
import { dayScenario, kitchenCloseOf } from './scenario.js';

/**
 * Spec 014, steps 3–4: the dishes and the program's days. A dish is resolved once against the catalog (its nutrients
 * from the grams). A week is generated the first time one of its days is asked for (`ensureWeek`): a row of
 * `plan_meals` for every meal, planned; eating, swapping, pinning change that row.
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

/** the dishes as the generator sees them */
export function genDishes(): GenDish[] {
	return [...resolvedDishes().values()].map(({ seed: d, n }) => ({
		code: d.code,
		slot: d.slot,
		name: d.name,
		place: d.place,
		days: d.days,
		night: d.night,
		tags: d.tags ?? [],
		kcal: n.kcal ?? 0
	}));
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

export function weekRules(db: Db): WeekRules {
	return {
		legumes: setting(db, 'food.week_legumes'),
		fish: setting(db, 'food.week_fish'),
		redMeat: setting(db, 'food.red_meat'),
		repeat: setting(db, 'food.week_repeat'),
		dayMin: setting(db, 'food.day_kcal_min'),
		dayMax: setting(db, 'food.day_kcal_max'),
		reserve: setting(db, 'food.plan_reserve'),
		freeKcal: setting(db, 'food.free_meal')
	};
}

const weekRows = (db: Db, start: DateStr) =>
	db
		.select()
		.from(planMeals)
		.where(and(gte(planMeals.date, start), lte(planMeals.date, weekDays(start)[6])))
		.all();

/**
 * The week's open meals by the generator: a meal with a row stays as it is (eaten, pinned, planned before), a past
 * day without a row keeps the template; the free meal is the template's (Saturday's lunch).
 */
function fill(db: Db, start: DateStr, seed: number, today: DateStr) {
	const rows = weekRows(db, start);
	const cells: (Cell & { row: boolean })[] = weekDays(start).flatMap((date) =>
		DAY_SLOTS.map((slot) => {
			const row = rows.find((r) => r.date === date && r.slot === slot);
			const base = templateOf(date, slot);
			const fixed = !!row || date < today || base === null;
			return { date, type: dayTypeOf(date), slot, code: row ? row.dish : base, fixed, base, row: !!row };
		})
	);
	const done = generate(cells, genDishes(), weekRules(db), seed);
	const now = new Date().toISOString();
	for (const [i, c] of done.entries()) {
		if (cells[i].row) continue;
		db.insert(planMeals).values({ date: c.date, slot: c.slot, dish: c.code, status: 'planned', updatedAt: now }).onConflictDoNothing().run();
	}
}

/** the week of `date`, generated once: the first week ever is the spec's template (seed 0), every next one turns it */
export function ensureWeek(db: Db, date: DateStr, today: DateStr) {
	const start = weekStart(date);
	if (db.select().from(planWeeks).where(eq(planWeeks.start, start)).get()) return;
	db.transaction(() => {
		const seed = db.select({ n: count() }).from(planWeeks).get()!.n;
		db.insert(planWeeks).values({ start, seed }).run();
		fill(db, start, seed, today);
	});
}

/**
 * «Пересобрать неделю»: the planned meals from today on that the owner did not pin are generated again, the rotation
 * turned once more (after the rules in the registry were changed, or just for other dishes).
 */
export function regenWeek(db: Db, date: DateStr, today: DateStr) {
	ensureWeek(db, date, today);
	const start = weekStart(date);
	const w = db.select().from(planWeeks).where(eq(planWeeks.start, start)).get()!;
	db.transaction(() => {
		const gone = weekRows(db, start).filter((r) => r.date >= today && r.status === 'planned' && !r.pinned);
		if (gone.length)
			db.delete(planMeals)
				.where(
					inArray(
						planMeals.id,
						gone.map((r) => r.id)
					)
				)
				.run();
		db.update(planWeeks)
			.set({ seed: w.seed + 1 })
			.where(eq(planWeeks.start, start))
			.run();
		fill(db, start, w.seed + 1, today);
	});
}

const NEXT: Partial<Record<Meal, Meal>> = { breakfast: 'lunch', lunch: 'snack', snack: 'dinner' };

/**
 * What a scenario does to a planned meal, read with the day (nothing stored): «Выход» takes its meal (a free meal at
 * the place), the meal after it is the lightest of its slot; a night shift takes the most protein of the dinners with
 * legumes and the snacks for the shift, and the breakfast after it is light. A pinned dish is not made lighter.
 */
function overlay(type: DayType, slot: Meal, code: string | null, pinned: boolean, sc: DayScenario | null, prev: DayScenario | null): { code: string | null; note: MealNote | null } {
	if (sc?.kind === 'outing' && sc.slot === slot) return { code: null, note: 'outing' };
	const all = genDishes();
	if (sc?.kind === 'night' && slot === 'dinner') {
		const d = candidates(all, type, 'dinner')
			.filter((x) => x.tags.includes('legume'))
			.sort((a, b) => (resolvedDishes().get(b.code)!.n.p ?? 0) - (resolvedDishes().get(a.code)!.n.p ?? 0))[0];
		if (d) return { code: d.code, note: 'night' };
	}
	if (sc?.kind === 'night' && slot === 'snack') {
		const d = all.find((x) => x.night && x.slot === 'snack');
		if (d) return { code: d.code, note: 'night' };
	}
	const after = (sc?.kind === 'outing' && NEXT[sc.slot] === slot) || (slot === 'breakfast' && (prev?.kind === 'night' || (prev?.kind === 'outing' && prev.slot === 'dinner')));
	if (after && !pinned && code) {
		const d = candidates(all, type, slot).sort((a, b) => a.kcal - b.kcal)[0];
		if (d) return { code: d.code, note: 'light' };
	}
	return { code, note: null };
}

export function planDay(db: Db, date: DateStr, today: DateStr = date): PlanDay {
	ensureWeek(db, date, today);
	const lines = linesReader(db);
	const rows = db.select().from(planMeals).where(eq(planMeals.date, date)).all();
	const freeKcal = setting(db, 'food.free_meal');
	const type = dayTypeOf(date);
	const sc = dayScenario(db, date);
	const prev = dayScenario(db, addDays(date, -1));
	const meals: PlanMealView[] = DAY_SLOTS.map((slot) => {
		const row = rows.find((r) => r.slot === slot);
		const stored = row ? row.dish : templateOf(date, slot);
		const pinned = row?.pinned ?? false;
		const status = row?.status ?? 'planned';
		// the plan's dish of an eaten meal is in from_dish when another was eaten
		const o = overlay(type, slot, status === 'planned' ? stored : (row?.fromDish ?? stored), pinned, sc, prev);
		const code = status === 'planned' ? o.code : stored;
		// eaten instead of the plan: against what the plan showed then, the scenario's dish included
		const fromCode = row?.fromDish && row.dish !== o.code ? row.fromDish : null;
		return {
			slot,
			dish: code ? dishView(code, lines) : null,
			status,
			fromCode,
			pinned,
			time: settingStr(db, `food.time_${slot}`),
			note: status === 'planned' ? o.note : null
		};
	});
	const planKcal = Math.round(meals.reduce((n, m) => n + (m.dish ? (m.dish.n.kcal ?? 0) : freeKcal), 0));
	return { date, type, meals, planKcal, freeKcal, scenario: sc, kitchenClose: kitchenCloseOf(db, date) };
}

/** the week: its days and the rules its dishes miss, in words */
export function weekView(db: Db, date: DateStr, today: DateStr): WeekView {
	const start = weekStart(date);
	const days = weekDays(start).map((d) => planDay(db, d, today));
	// the rules hold the week's own dishes (or what was eaten): a scenario's day is not a failure (Spec 015)
	const rows = weekRows(db, start);
	const cells: Cell[] = days.flatMap((d) =>
		d.meals.map((m) => ({ date: d.date, type: d.type, slot: m.slot, code: rows.find((r) => r.date === d.date && r.slot === m.slot)?.dish ?? null, fixed: true }))
	);
	const rules = weekRules(db);
	return { start, days, warnings: weekWarnings(cells, genDishes(), rules, today), reserve: rules.reserve };
}

function mealOf(db: Db, date: DateStr, slot: unknown) {
	if (!isMeal(slot)) throw new InputError('Нет такого приёма');
	const day = planDay(db, date);
	return { day, meal: day.meals.find((m) => m.slot === slot)!, slot };
}
function optionsOf(db: Db, day: PlanDay, meal: PlanMealView): SwapOption[] {
	const base = meal.dish ? (meal.dish.n.kcal ?? 0) : day.freeKcal;
	const lines = linesReader(db);
	return candidates(genDishes(), day.type, meal.slot)
		.filter((d) => d.code !== meal.dish?.code)
		.map((d) => dishView(d.code, lines))
		.map((dish) => ({ dish, diff: Math.round((dish.n.kcal ?? 0) - base) }))
		.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
}

/**
 * «Заменить»: dishes the meal may take (lunch: of the day's place — the office's on an office day), within ± the
 * registry's share of calories, the nearest first; at least two, so there is always a choice.
 */
export function swapOptions(db: Db, date: DateStr, slot: unknown): SwapOption[] {
	const { day, meal } = mealOf(db, date, slot);
	const all = optionsOf(db, day, meal);
	const base = meal.dish ? (meal.dish.n.kcal ?? 0) : day.freeKcal;
	const share = setting(db, 'food.swap_kcal') / 100;
	const close = all.filter((o) => Math.abs(o.diff) <= base * share).slice(0, 3);
	return close.length >= 2 ? close : all.slice(0, 2);
}

/** «Неделя»: every dish the meal may take, the nearest in calories first */
export function planOptions(db: Db, date: DateStr, slot: unknown): SwapOption[] {
	const { day, meal } = mealOf(db, date, slot);
	return optionsOf(db, day, meal);
}

function rowOf(db: Db, date: DateStr, slot: Meal) {
	return db
		.select()
		.from(planMeals)
		.where(and(eq(planMeals.date, date), eq(planMeals.slot, slot)))
		.get();
}
function put(db: Db, date: DateStr, slot: Meal, v: { dish: string | null; status: 'planned' | 'eaten' | 'swapped'; fromDish: string | null; entryIds: number[]; pinned: boolean }) {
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
	const { meal, slot: s } = mealOf(db, date, slot);
	if (meal.status === 'eaten') throw new InputError('Этот приём уже записан');
	const dishCode = typeof code === 'string' && code ? code : meal.dish?.code;
	if (!dishCode) throw new InputError('Свободный приём: запишите, что съели, в «Питании»');
	const r = resolvedDishes().get(dishCode);
	if (!r || r.seed.slot !== s) throw new InputError('Это блюдо другого приёма');
	// the week's dish stays in from_dish, so «Вернуть план» brings it back (a scenario's dish is read, not stored)
	const planned = rowOf(db, date, s)?.dish ?? meal.dish?.code ?? null;
	return db.transaction(() => {
		const ids = r.items.map((i) => addEntry(db, { date, meal: s, ref: i.ref, amount: i.grams, portion: '' }));
		put(db, date, s, { dish: dishCode, status: 'eaten', fromDish: dishCode !== planned ? planned : null, entryIds: ids, pinned: meal.pinned });
		return ids;
	});
}

/** «Съел другое»: the meal is marked as swapped; what was eaten is written in «Питании» as always */
export function ateOther(db: Db, date: DateStr, slot: unknown) {
	const { meal, slot: s } = mealOf(db, date, slot);
	if (meal.status === 'eaten') throw new InputError('Этот приём уже записан по плану — сначала отмените');
	const stored = rowOf(db, date, s);
	put(db, date, s, { dish: stored ? stored.dish : (meal.dish?.code ?? null), status: 'swapped', fromDish: null, entryIds: [], pinned: meal.pinned });
}

/** back to the plan: the entries «Съел по плану» wrote leave the journal (those still there), the planned dish is back */
export function undoMeal(db: Db, date: DateStr, slot: unknown) {
	const { slot: s } = mealOf(db, date, slot);
	const row = rowOf(db, date, s);
	if (!row || row.status === 'planned') return;
	let ids: number[] = [];
	try {
		ids = (JSON.parse(row.entryIds) as unknown[]).filter((x): x is number => typeof x === 'number');
	} catch {
		ids = [];
	}
	db.transaction(() => {
		if (ids.length) db.delete(foodLog).where(and(inArray(foodLog.id, ids), eq(foodLog.date, date))).run();
		put(db, date, s, { dish: row.fromDish ?? row.dish, status: 'planned', fromDish: null, entryIds: [], pinned: row.pinned });
	});
}

/** «Неделя»: the owner puts a dish on a meal — pinned, «Пересобрать» keeps it; `code` null only unpins */
export function setPlanned(db: Db, date: DateStr, slot: unknown, code: unknown) {
	const { day, meal, slot: s } = mealOf(db, date, slot);
	if (meal.status !== 'planned') throw new InputError('Этот приём уже отмечен');
	if (code === null) return void put(db, date, s, { dish: rowOf(db, date, s)?.dish ?? meal.dish?.code ?? null, status: 'planned', fromDish: null, entryIds: [], pinned: false });
	if (typeof code !== 'string' || !candidates(genDishes(), day.type, s).some((d) => d.code === code)) throw new InputError('Это блюдо не подходит этому приёму');
	put(db, date, s, { dish: code, status: 'planned', fromDish: null, entryIds: [], pinned: true });
}
