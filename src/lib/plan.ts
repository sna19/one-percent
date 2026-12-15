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

/** what a day's scenario did to a meal: «Выход» took it, the night shift chose it, the meal after is lighter */
export type MealNote = 'outing' | 'night' | 'light';

/** a day's scenario (step 4): «Выход» — a place and the meal it takes; «Ночная смена» */
export type Scenario = 'outing' | 'night';
export type OutingPlace = 'bath' | 'pizza' | 'restaurant' | 'guests';
export interface DayScenario {
	kind: Scenario;
	place: OutingPlace | null;
	/** the meal «Выход» takes */
	slot: 'lunch' | 'dinner';
}

/** Spec 015, «Сценарии дня» — what to choose at a place: general texts, nothing personal */
export const OUTING_PLACES: { key: OutingPlace; label: string; tips: string[] }[] = [
	{
		key: 'bath',
		label: 'Баня',
		tips: [
			'Дома перед баней — белок и овощи; с собой — овощи и фрукты.',
			'Солёная рыба — красная линия.',
			'Ни капли алкоголя до парилки и в ней: вместе с жаром это опасно для давления.',
			'Пиво — не больше 0,33 л и только после бани.',
			'Воду — каждый час.'
		]
	},
	{
		key: 'pizza',
		label: 'Пицца',
		tips: ['Сначала большой салат.', 'Потом 2 куска тонкой овощной пиццы.', 'Без чесночного хлеба и двойного сыра.', 'Если место можно выбрать — гриль с рыбой или курицей.']
	},
	{
		key: 'restaurant',
		label: 'Ресторан',
		tips: ['Рыба или курица на гриле с овощами.', 'Соус отдельно, корзинку с хлебом не трогать.', 'Десерт — один на двоих или фрукты.']
	},
	{
		key: 'guests',
		label: 'Гости',
		tips: ['Начать с салата.', 'Одна тарелка: белок и овощи.', 'На десерт — фрукты.', 'После еды — встать из-за стола.']
	}
];
export const isOutingPlace = (v: unknown): v is OutingPlace => OUTING_PLACES.some((p) => p.key === v);

export const NIGHT_TIPS = [
	'Плотный ужин: белок и бобовые.',
	'С собой — два перекуса: йогурт, фрукт, несолёные орехи.',
	'Без энергетиков и фастфуда.',
	'Кофе — только в первой половине смены.',
	'Кухня этой ночью не закрывается.',
	'После смены — лёгкий завтрак и сон.'
];

/** the day type's one line (Spec 015, «Сценарии дня») */
export const DAY_TIP: Record<DayType, string> = {
	office: 'Обед по правилу тарелки: половина — овощи, соус отдельно, хлеба нет. Сок — нет: вода, чай, кофе. Ужин — без соли: в столовой еда солёная.',
	home: 'Еда по часам; на рабочем месте еды нет, перекус разложен заранее. После обеда — 10 минут ходьбы.',
	weekend: 'Завтрак — в течение часа после подъёма. За семейным столом: сначала салат, одна тарелка, без добавки.'
};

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
	/** the meal's time by the registry, 'HH:MM' */
	time: string;
	/** a scenario changed the meal */
	note: MealNote | null;
}

export interface PlanDay {
	date: DateStr;
	type: DayType;
	meals: PlanMealView[];
	/** the plan's sum: what was eaten by the plan and what is still planned */
	planKcal: number;
	/** the free meal's limit, kcal (an outing counts as much) */
	freeKcal: number;
	scenario: DayScenario | null;
	/** 'HH:MM' from which the kitchen is closed; null on a night shift */
	kitchenClose: string | null;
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

/** a mean of the pressure's sittings */
export interface BpMean {
	sys: number;
	dia: number;
	n: number;
}

/** Spec 015, step 6 — «Итоги недели» of the program */
export interface PlanSummary {
	start: DateStr;
	/** the days counted: up to yesterday; a past week — all seven */
	days: number;
	plan: {
		/** eaten by the plan: its dish or an alternative from «Заменить» */
		byPlan: number;
		/** «Съел другое» */
		other: number;
		/** a day gone by, the meal not marked */
		unmarked: number;
		/** byPlan of the meals with a dish, %; null — nothing marked in the week */
		share: number | null;
		outings: number;
		nights: number;
	};
	weight: {
		/** the trend at the end of the week before and at the end of this one (today for the current week) */
		from: number | null;
		to: number | null;
		next: number | null;
		left: number | null;
		/** milestones passed in the week */
		passed: number[];
	};
	salt: {
		/** days with food written / of them above the sodium limit */
		logged: number;
		salty: number;
		limit: number;
		/** the pressure after salty days and after the rest; null — fewer sittings than `min` */
		after: BpMean | null;
		other: BpMean | null;
		sittings: { after: number; other: number };
		min: number;
	};
	/** the offer to lower the norm; only in the current week */
	cut: { from: number; to: number; weeks: number; share: number; kgFrom: number; kgTo: number } | null;
}

/** the week's screen: the plan and, for a week begun, its summary */
export type WeekPage = WeekView & { summary: PlanSummary };

/** '08:00' → '8:00' */
export const timeText = (t: string) => t.replace(/^0(?=\d:)/, '');

export const WEEKDAY_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

/** the slots in the order of the day (the journal's meals, the snack before dinner) */
export const DAY_SLOTS: Meal[] = ['breakfast', 'lunch', 'snack', 'dinner'];
export const SLOT_LABEL: Record<Meal, string> = { breakfast: 'Завтрак', lunch: 'Обед', snack: 'Перекус', dinner: 'Ужин' };
