import type { DateStr } from './dates.js';
import type { Meal, Nutrients } from './food.js';
import type { FoodTag } from './redlines.js';

/**
 * Spec 014 «Программа питания», step 3 (15.12.2026): the dishes and the day. A dish is foods of «Питание»'s catalog
 * with grams — its calories, protein, salt are counted from them; «Съел по плану» writes them to the journal in one
 * tap. The day's dishes come from the week's template by the type of the day (the generator of step 4 will vary them).
 */

/** where a dish is eaten: lunch on an office day takes «office» dishes (the canteen, a box from home) */
export type Place = 'home' | 'office' | 'any';
export type DayType = 'office' | 'home' | 'weekend';
export const DAY_TYPE_LABEL: Record<DayType, string> = { office: 'Офис', home: 'Дом, работа', weekend: 'Выходной' };

export type MealStatus = 'planned' | 'eaten' | 'swapped' | 'skipped';

export interface DishItemView {
	ref: string;
	name: string;
	grams: number;
	/** the red lines of the food (A–C shown as ⛔) */
	lines: FoodTag[];
}

export interface DishView {
	code: string;
	slot: Meal;
	name: string;
	place: Place;
	note: string | null;
	items: DishItemView[];
	/** counted from the items */
	n: Nutrients;
}

export interface PlanMealView {
	slot: Meal;
	/** null — the free meal of the week: whatever, within its limit */
	dish: DishView | null;
	status: MealStatus;
	/** the planned dish when another was eaten instead («Заменить») */
	fromCode: string | null;
	/** chosen by the owner in «Неделя»: the generator keeps it */
	pinned: boolean;
}

export interface PlanDay {
	date: DateStr;
	type: DayType;
	meals: PlanMealView[];
	/** the plan's sum: what was eaten by the plan and what is still planned */
	planKcal: number;
	/** the free meal's limit, kcal */
	freeKcal: number;
}

/** the red lines of a dish: of its foods, once each */
export const dishLines = (d: DishView): FoodTag[] => [...new Set(d.items.flatMap((i) => i.lines))];

/** a swap: a dish of the same meal and place, about as many calories */
export interface SwapOption {
	dish: DishView;
	/** kcal against the dish swapped: +40, −25 */
	diff: number;
}

/** a week of the plan: its days and the rules it does not meet, in words */
export interface WeekView {
	start: DateStr;
	days: PlanDay[];
	warnings: string[];
	/** the dishes' calories of a day plus this reserve are held within the registry's range */
	reserve: number;
}

export const WEEKDAY_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

/** the slots in the order of the day (the journal's meals, the snack before dinner) */
export const DAY_SLOTS: Meal[] = ['breakfast', 'lunch', 'snack', 'dinner'];
export const SLOT_LABEL: Record<Meal, string> = { breakfast: 'Завтрак', lunch: 'Обед', snack: 'Перекус', dinner: 'Ужин' };
