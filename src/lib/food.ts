import type { FoodTag } from './redlines.js';
import { addDays, diffDays, type DateStr } from './dates.js';

/**
 * «Питание» (owner 9.12.2026): «одна из самых больших проблем — я не знаю сколько калорий я потребляю. Только когда
 * записываются калории — есть контроль… белки, углеводы, жиры, витамины, и СОЛЬ!». Pure logic shared by the server and
 * the screens: the nutrients, the day's targets, the weight's trend. The design follows the research in
 * docs/specs/014-food-tracker.md: logging often matters more than logging exactly, so the fewest taps; salt and potassium
 * in front for the blood pressure; a smoothed weight trend instead of the day's number.
 */

/** per 100 g (or 100 ml) of a food, or the total of an entry; null — not known */
export const NUTRIENT_KEYS = ['kcal', 'p', 'f', 'c', 'fib', 'sug', 'sat', 'na', 'k', 'ca', 'fe', 'mg', 'vc', 'vd', 'b12', 'chol', 'alc'] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Record<NutrientKey, number | null>;

export interface NutrientInfo {
	key: NutrientKey;
	label: string;
	unit: string;
	/** a daily value for «% of the day» when the profile gives none (adult man, WHO / ESC 2024 / US DV) */
	daily: number | null;
	/** less is better (an upper limit) */
	limit?: boolean;
}
export const NUTRIENTS: NutrientInfo[] = [
	{ key: 'kcal', label: 'Калории', unit: 'ккал', daily: null },
	{ key: 'p', label: 'Белки', unit: 'г', daily: null },
	{ key: 'f', label: 'Жиры', unit: 'г', daily: null },
	{ key: 'sat', label: 'насыщенные', unit: 'г', daily: 20, limit: true },
	{ key: 'c', label: 'Углеводы', unit: 'г', daily: null },
	{ key: 'sug', label: 'сахара', unit: 'г', daily: 50, limit: true },
	{ key: 'fib', label: 'Клетчатка', unit: 'г', daily: 30 },
	{ key: 'na', label: 'Натрий', unit: 'мг', daily: 2000, limit: true },
	{ key: 'k', label: 'Калий', unit: 'мг', daily: 3500 },
	{ key: 'ca', label: 'Кальций', unit: 'мг', daily: 1000 },
	{ key: 'mg', label: 'Магний', unit: 'мг', daily: 400 },
	{ key: 'fe', label: 'Железо', unit: 'мг', daily: 8 },
	{ key: 'vc', label: 'Витамин C', unit: 'мг', daily: 90 },
	{ key: 'vd', label: 'Витамин D', unit: 'мкг', daily: 15 },
	{ key: 'b12', label: 'Витамин B12', unit: 'мкг', daily: 2.4 },
	{ key: 'chol', label: 'Холестерин', unit: 'мг', daily: 300, limit: true },
	{ key: 'alc', label: 'Алкоголь', unit: 'г', daily: null }
];
export const empty = (): Nutrients => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null])) as Nutrients;

/** salt from sodium: 1 g of sodium is 2.54 g of salt */
export const SALT_PER_NA = 2.54;
export const saltG = (naMg: number | null) => (naMg === null ? null : (naMg * SALT_PER_NA) / 1000);

/** a food's nutrients for this many grams */
export function scale(per100: Nutrients, grams: number): Nutrients {
	const out = empty();
	for (const k of NUTRIENT_KEYS) out[k] = per100[k] === null ? null : Math.round(per100[k]! * grams) / 100;
	return out;
}
/** the sum of entries: a nutrient unknown in some entries counts what is known */
export function sum(list: Nutrients[]): Nutrients {
	const out = empty();
	for (const n of list) for (const k of NUTRIENT_KEYS) if (n[k] !== null) out[k] = (out[k] ?? 0) + n[k]!;
	for (const k of NUTRIENT_KEYS) if (out[k] !== null) out[k] = Math.round(out[k]! * 100) / 100;
	return out;
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: { key: Meal; label: string }[] = [
	{ key: 'breakfast', label: 'Завтрак' },
	{ key: 'lunch', label: 'Обед' },
	{ key: 'dinner', label: 'Ужин' },
	{ key: 'snack', label: 'Перекусы' }
];
export const isMeal = (m: unknown): m is Meal => MEALS.some((x) => x.key === m);
/** the meal the clock suggests: before 11 — breakfast, before 16 — lunch, before 21 — dinner, then a snack */
export function mealOf(hour: number): Meal {
	return hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snack';
}

export interface Portion {
	label: string;
	grams: number;
}

/** USDA's portion words in Russian: «1 cup, chopped» → «стакан, chopped» is enough to understand */
const WORDS: [RegExp, string][] = [
	[/\bfl oz\b/gi, 'жидк. унция'],
	[/\bcups?\b/gi, 'стакан'],
	[/\b(tbsp|tablespoons?)\b/gi, 'ст. ложка'],
	[/\b(tsp|teaspoons?)\b/gi, 'ч. ложка'],
	[/\boz\b/gi, 'унция'],
	[/\bslices?\b/gi, 'ломтик'],
	[/\bpieces?\b/gi, 'кусок'],
	[/\bservings?\b/gi, 'порция'],
	[/\blarge\b/gi, 'крупный'],
	[/\bmedium\b/gi, 'средний'],
	[/\bsmall\b/gi, 'маленький'],
	[/\bextra\b/gi, 'очень'],
	[/\bwhole\b/gi, 'целый'],
	[/\b(package|container)\b/gi, 'упаковка'],
	[/\bbottle\b/gi, 'бутылка'],
	[/\bcan\b/gi, 'банка'],
	[/\bfruit\b/gi, 'плод'],
	[/\bpat\b/gi, 'кусочек'],
	[/\bstalk\b/gi, 'стебель'],
	[/\bleaf\b/gi, 'лист']
];
export const ruPortion = (s: string) => WORDS.reduce((x, [re, to]) => x.replace(re, to), s);

export type Sex = 'm' | 'f';
export interface Profile {
	sex: Sex | null;
	birthYear: number | null;
	heightCm: number | null;
	/** the activity factor over the resting energy: 1.2 sitting … 1.725 very active */
	activity: number;
	goalKg: number | null;
	/** kg a week to lose; 0 — keep */
	paceKg: number;
	/** g of protein per kg of the goal weight (or the current one without a goal) */
	proteinPerKg: number;
	/** the day's sodium limit, mg; ESC 2024: under 2 g */
	sodiumMg: number;
	/** the owner's own calorie target over the computed one */
	kcalOverride: number | null;
}
export const DEFAULT_PROFILE: Profile = { sex: null, birthYear: null, heightCm: null, activity: 1.375, goalKg: null, paceKg: 0.5, proteinPerKg: 1.5, sodiumMg: 2000, kcalOverride: null };
export const ACTIVITY: { value: number; label: string; hint: string }[] = [
	{ value: 1.2, label: 'Сидячий', hint: 'офис, почти без прогулок' },
	{ value: 1.375, label: 'Лёгкий', hint: 'прогулки, 1–3 тренировки в неделю' },
	{ value: 1.55, label: 'Средний', hint: '3–5 тренировок или работа на ногах' },
	{ value: 1.725, label: 'Высокий', hint: 'тренировки почти каждый день' }
];
export const PACES = [0, 0.25, 0.5, 0.75, 1];
/** 1 kg of body weight in kcal — the static rule (Hall 2011: the body adapts, so it is a start, not a law) */
export const KCAL_PER_KG = 7700;

export interface Targets {
	/** resting energy, Mifflin–St Jeor */
	bmr: number | null;
	/** the day's spend: resting × activity */
	tdee: number | null;
	kcal: number | null;
	p: number | null;
	f: number | null;
	c: number | null;
	fib: number;
	na: number;
	k: number;
	/** where kcal came from */
	source: 'own' | 'formula' | 'none';
	/** the floor kept the target from going lower */
	floored: boolean;
}

/** Mifflin–St Jeor (Frankenfield 2005: the most reliable in obesity, ±10% for most) */
export function bmrOf(p: Pick<Profile, 'sex' | 'birthYear' | 'heightCm'>, kg: number | null, year: number): number | null {
	if (!p.sex || !p.birthYear || !p.heightCm || !kg) return null;
	return Math.round(10 * kg + 6.25 * p.heightCm - 5 * (year - p.birthYear) + (p.sex === 'm' ? 5 : -161));
}

/**
 * The day's targets: the spend less the pace's deficit (0.5 kg a week ≈ 550 kcal), never under 1500 (men) / 1200
 * (women) without a doctor; protein by the goal weight; fat 30% of the calories, carbs the rest; sodium by the profile;
 * fibre and potassium from the registry (`food.fiber`, `food.potassium`, Spec 014), else 30 g and 3.5 g (WHO).
 */
export function targetsOf(p: Profile, kg: number | null, year: number, tdeeOwn: number | null = null, norms: { fib?: number; k?: number } = {}): Targets {
	const bmr = bmrOf(p, kg, year);
	const tdee = tdeeOwn ?? (bmr === null ? null : Math.round(bmr * p.activity));
	const floor = p.sex === 'f' ? 1200 : 1500;
	let kcal: number | null = null;
	let floored = false;
	let source: Targets['source'] = 'none';
	if (p.kcalOverride) ((kcal = p.kcalOverride), (source = 'own'));
	else if (tdee !== null) {
		const raw = tdee - Math.round((p.paceKg * KCAL_PER_KG) / 7);
		floored = raw < floor;
		kcal = Math.round(Math.max(raw, floor) / 10) * 10;
		source = 'formula';
	}
	const ref = p.goalKg ?? kg;
	const protein = ref ? Math.round(ref * p.proteinPerKg) : null;
	const fat = kcal ? Math.round((kcal * 0.3) / 9) : null;
	const carbs = kcal && protein !== null && fat !== null ? Math.max(Math.round((kcal - protein * 4 - fat * 9) / 4), 0) : null;
	return { bmr, tdee, kcal, p: protein, f: fat, c: carbs, fib: norms.fib ?? (p.sex === 'f' ? 25 : 30), na: p.sodiumMg, k: norms.k ?? 3500, source, floored };
}

export interface WeightPoint {
	date: DateStr;
	kg: number;
}
export interface TrendPoint extends WeightPoint {
	trend: number;
}
/**
 * The weight's trend: an exponential moving average over the days (a tenth of each new weighing), the gaps filled by
 * the last trend — the day's water and salt swing a kilo, the trend shows where the body goes.
 */
export function trendOf(list: WeightPoint[], alpha = 0.1): TrendPoint[] {
	const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
	const out: TrendPoint[] = [];
	let t: number | null = null;
	let prev: DateStr | null = null;
	for (const w of sorted) {
		if (t === null) t = w.kg;
		else {
			// a gap of several days: the trend moves as if each missing day weighed what this day weighs
			const gap = Math.max(diffDays(prev!, w.date), 1);
			for (let i = 0; i < gap; i++) t = t + alpha * (w.kg - t);
		}
		prev = w.date;
		out.push({ ...w, trend: Math.round(t * 100) / 100 });
	}
	return out;
}
/** the trend on a day: the last point on or before it */
export function trendOn(points: TrendPoint[], date: DateStr): number | null {
	let x: number | null = null;
	for (const p of points) if (p.date <= date) x = p.trend;
	return x;
}
/** kg a week the trend moved over the last `days` (null without a weighing that far back) */
export function weeklyRate(points: TrendPoint[], today: DateStr, days = 14): number | null {
	if (points.length < 2) return null;
	const first = points.find((p) => p.date >= addDays(today, -days)) ?? points[0];
	const last = points.at(-1)!;
	const span = diffDays(first.date, last.date);
	if (span < 6) return null;
	return Math.round(((last.trend - first.trend) / span) * 7 * 100) / 100;
}

/**
 * The spend from the owner's own numbers (MacroFactor's idea): over the last weeks, what was eaten less what the
 * trend says was lost — `intake − Δkg × 7700 / days`. Only with 14+ days of weighings and food on 80% of the days:
 * the days not written would read as days not eaten.
 */
export function tdeeFromData(intake: { date: DateStr; kcal: number }[], points: TrendPoint[], today: DateStr, days = 21): { tdee: number; days: number } | null {
	const from = addDays(today, -days);
	const inside = points.filter((p) => p.date >= from && p.date < today);
	if (inside.length < 2) return null;
	const span = diffDays(inside[0].date, inside.at(-1)!.date);
	if (span < 14) return null;
	const eaten = intake.filter((x) => x.date >= inside[0].date && x.date < inside.at(-1)!.date && x.kcal > 0);
	if (eaten.length < span * 0.8) return null;
	const avg = eaten.reduce((n, x) => n + x.kcal, 0) / eaten.length;
	const lost = inside[0].trend - inside.at(-1)!.trend;
	return { tdee: Math.round((avg + (lost * KCAL_PER_KG) / span) / 10) * 10, days: span };
}

/** «1 250» → numbers as the screen shows them */
export const fmt = (x: number | null | undefined, d = 0) => (x === null || x === undefined ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 }));

// ── what the screens get (the server builds it: src/lib/server/food/diary.ts) ───────────────────────

/** A food as the screens see it: from the catalog or the owner's own. */
/**
 * What a food is, for its marks: 'produce' — vegetables and fruit (their sugar is the fruit's own, not a warning),
 * 'drink' — counted per 100 ml with the stricter limits of drinks.
 */
export type FoodKind = 'produce' | 'drink' | null;

/** a mark on a food: what it is rich in, or what there is too much of */
export type Tag = 'salty' | 'sweet' | 'fatty' | 'protein' | 'fiber' | 'k' | 'mg' | 'ca' | 'fe' | 'vc';

/**
 * Too much (red), per 100 g: the Israeli red front-of-pack label, phase 2 (since 2021) — sodium over 400 mg, sugars
 * over 10 g, saturated fat over 4 g; drinks per 100 ml: 300 mg, 5 g, 3 g.
 * Rich in (green), the EU nutrition claims: protein — at least 20% of the energy (and 8 g, so a leaf is not «protein»);
 * fibre — 6 g per 100 g or 3 g per 100 kcal; minerals and vitamin C — 15% of the daily value per 100 g (7.5% per
 * 100 ml of a drink) and half of it per 100 kcal, so a dense snack is not «rich»: potassium 300 mg, magnesium 56,
 * calcium 120, iron 2.1, vitamin C 12.
 */
export const TAGS: Record<Tag, { label: string; good: boolean; key: NutrientKey; unit: string; what: string }> = {
	salty: { label: 'Солёное', good: false, key: 'na', unit: 'мг', what: 'натрий' },
	sweet: { label: 'Сладкое', good: false, key: 'sug', unit: 'г', what: 'сахара' },
	fatty: { label: 'Жирное', good: false, key: 'sat', unit: 'г', what: 'насыщенные жиры' },
	protein: { label: 'Белок', good: true, key: 'p', unit: 'г', what: 'белок' },
	fiber: { label: 'Клетчатка', good: true, key: 'fib', unit: 'г', what: 'клетчатка' },
	k: { label: 'Калий', good: true, key: 'k', unit: 'мг', what: 'калий' },
	mg: { label: 'Магний', good: true, key: 'mg', unit: 'мг', what: 'магний' },
	ca: { label: 'Кальций', good: true, key: 'ca', unit: 'мг', what: 'кальций' },
	fe: { label: 'Железо', good: true, key: 'fe', unit: 'мг', what: 'железо' },
	vc: { label: 'Витамин C', good: true, key: 'vc', unit: 'мг', what: 'витамин C' }
};
const RED = { solid: { na: 400, sug: 10, sat: 4 }, drink: { na: 300, sug: 5, sat: 3 } };
const RICH = { k: 300, mg: 56, ca: 120, fe: 2.1, vc: 12 } as const;

/** the marks of a food by its nutrients per 100 g (ml): the warnings first, then what it is rich in */
export function tagsOf(n: Nutrients, kind: FoodKind = null): Tag[] {
	const red = kind === 'drink' ? RED.drink : RED.solid;
	const over = (v: number | null, limit: number) => v !== null && v > limit;
	const tags: Tag[] = [];
	if (over(n.na, red.na)) tags.push('salty');
	if (kind !== 'produce' && over(n.sug, red.sug)) tags.push('sweet');
	if (over(n.sat, red.sat)) tags.push('fatty');
	const kcal = n.kcal ?? 0;
	if (n.p !== null && n.p >= 8 && kcal > 0 && (n.p * 4) / kcal >= 0.2) tags.push('protein');
	if (n.fib !== null && (n.fib >= 6 || (kcal > 0 && n.fib >= 1 && (n.fib / kcal) * 100 >= 3))) tags.push('fiber');
	const share = kind === 'drink' ? 0.5 : 1;
	// and half of it per 100 kcal too: chocolate has magnesium per 100 g, but with 530 kcal
	const dense = (v: number, t: number) => kcal <= 0 || (v / kcal) * 100 >= t / 2;
	for (const k of ['k', 'mg', 'ca', 'fe', 'vc'] as const) {
		const v = n[k] ?? 0;
		if (v >= RICH[k] * share && dense(v, RICH[k])) tags.push(k);
	}
	return tags;
}

export interface FoodView {
	ref: string;
	name: string;
	/** a note under the name: USDA's English name, the brand */
	sub: string | null;
	group: string | null;
	unit: 'g' | 'ml';
	per100: Nutrients;
	portions: Portion[];
	/** everyday — Russian names; moh — Israel's Ministry of Health «צמרת»; off — Open Food Facts (Israel); usda; custom */
	source: 'everyday' | 'moh' | 'off' | 'usda' | 'custom';
	kind: FoodKind;
	tags: Tag[];
	/** the red lines it shows (Spec 014): by its name, the owner's hand and the health profile */
	lines?: FoodTag[];
}

export interface Entry extends Nutrients {
	id: number;
	date: DateStr;
	meal: Meal;
	ref: string;
	name: string;
	amount: number;
	portion: string;
	grams: number | null;
	kcal: number;
	/** the food's marks, by the entry's own nutrients (filled when the day is read) */
	tags?: Tag[];
	lines?: FoodTag[];
	/** when it was written (ISO, UTC): an entry after the kitchen closed gets a quiet mark */
	at?: string;
}

/** a food eaten before: one tap adds it again as it was last time */
export interface Recent {
	ref: string;
	name: string;
	amount: number;
	portion: string;
	grams: number | null;
	kcal: number;
	meal: Meal;
	times: number;
	tags: Tag[];
	lines?: FoodTag[];
}

export interface Body {
	profile: Profile;
	targets: Targets;
	/** the trend's weight today (or the last known) */
	trendKg: number | null;
	/** the weighing of the day asked, if any */
	dayKg: number | null;
	weeklyKg: number | null;
	/** the spend from the owner's own data, when there is enough */
	tdeeData: { tdee: number; days: number } | null;
}

/**
 * what «Что съесть» picks for: what the day lacks most; one nutrient; one of the owner's health aims (blood pressure,
 * vessels, blood sugar); «sweet» — instead of the sweet
 */
export type AdviceGoal = 'now' | 'bp' | 'vessels' | 'sugar' | 'sweet' | 'protein' | 'fiber' | 'k';
/** the health aims: every idea is weighed by them, and each has its own view */
export type Aim = 'bp' | 'vessels' | 'sugar';
export const AIMS: Aim[] = ['bp', 'vessels', 'sugar'];
export const isAim = (g: string): g is Aim => (AIMS as string[]).includes(g);
/** what the mentor's sheet opens on: a pick for a goal, the shopping list, eating out */
export type AdviceView = AdviceGoal | 'shop' | 'out';
export const ADVICE_GOALS: { key: AdviceGoal; label: string }[] = [
	{ key: 'now', label: 'Сейчас' },
	{ key: 'bp', label: 'Давление' },
	{ key: 'vessels', label: 'Сосуды' },
	{ key: 'sugar', label: 'Сахар' },
	{ key: 'sweet', label: 'Сладкое' },
	{ key: 'protein', label: 'Белок' },
	{ key: 'fiber', label: 'Клетчатка' },
	{ key: 'k', label: 'Калий' }
];
export type AdviceIcon = 'carrot' | 'apple' | 'salad' | 'bean' | 'egg' | 'fish' | 'milk' | 'nut' | 'wheat' | 'cherry' | 'citrus' | 'grape' | 'leaf' | 'drumstick' | 'banana' | 'candy' | 'soup' | 'cup';

/** one idea: a food and how much, what it gives towards the day, and how to eat it */
export interface AdviceItem {
	ref: string;
	name: string;
	amount: number;
	portion: string;
	grams: number;
	kcal: number;
	/** what it adds to what is lacking: «+7 г клетчатки», «нитраты», «0,1 г соли» */
	gains: { key: string; value: number; text: string }[];
	tip: string;
	icon: AdviceIcon;
	tags: Tag[];
	/** eaten often, or taken from the advice before — the owner's own */
	mine: boolean;
}

/** a nutrient of the day against its target, and the foods that gave most of it today */
export interface AdviceStat {
	key: 'fib' | 'p' | 'k' | 'produce' | 'sug';
	label: string;
	value: number;
	target: number | null;
	unit: string;
	top: { name: string; value: number }[];
}

export interface Advice {
	goal: AdviceGoal;
	/** «Осталось 420 ккал · не хватает клетчатки и белка» */
	title: string;
	note: string | null;
	/** kcal left today (null without a target) */
	left: number | null;
	/** what lacks, the most first: chips that open the sheet on it */
	lacks: { goal: AdviceGoal; text: string }[];
	stat: AdviceStat | null;
	/** an aim's view: where the day stands on what matters for it */
	checks: AdviceCheck[];
	items: AdviceItem[];
}

/** one line of an aim's day: salt against its limit, potassium against its target, fish this week… */
export interface AdviceCheck {
	label: string;
	value: number;
	target: number;
	unit: string;
	/** a limit — less is better; else a target — more is better */
	limit: boolean;
	/** decimals to show */
	digits: number;
	state: 'good' | 'near' | 'low' | 'over';
	/** what it means, when the number alone does not say: «за 7 дней» */
	note?: string;
}

/** a food written with one tap, without a search: the vegetables, a fruit, the dressing */
export interface QuickFood {
	ref: string;
	/** the chip's word: «Салат» */
	label: string;
	icon: 'salad' | 'carrot' | 'apple' | 'droplet' | 'sparkle';
	name: string;
	amount: number;
	portion: string;
	grams: number;
	kcal: number;
}

/** vegetables and fruit a day, grams: WHO — at least 400 */
export const PRODUCE_G = 400;

export interface DayData {
	date: DateStr;
	entries: Entry[];
	totals: Nutrients;
	/** grams of vegetables and fruit of the day (the everyday foods of those groups) */
	produceG: number;
	body: Body;
	recent: Recent[];
	/** the starred foods, as «Недавние» shows them: first, and in a tab of their own */
	favorites: Recent[];
	quick: QuickFood[];
	custom: FoodView[];
	/** «Что съесть сейчас»: for today only (the hour comes from the phone) */
	advice: Advice | null;
	/** the day's week, Sunday to Saturday: calories of each day, null where nothing is written */
	week: { date: DateStr; kcal: number | null }[];
	/** 'HH:MM' from which the kitchen is closed (the program); null on a night shift */
	kitchenClose: string | null;
}

/**
 * A Hebrew word inside a Russian line, isolated (FSI…PDI) so the numbers around it keep their places:
 * without it «גביע · 120 ккал» shows as «120 · גביע ккал».
 */
export const iso = (s: string) => (/[\u0590-\u05FF]/.test(s) ? `\u2068${s}\u2069` : s);
/** each Hebrew run inside a Russian sentence isolated: «вместо коттеджа — גבינה לבנה 5% или טבורוג» keeps its order */
export const isoRuns = (s: string) => s.replace(/[\u0590-\u05FF][\u0590-\u05FF0-9%'"׳״ ]*[\u0590-\u05FF0-9%]|[\u0590-\u05FF]/g, (m) => `\u2068${m}\u2069`);
/** «2 шт · 100 г», «ломтик · 32 г», «1,5 × стакан · 252 г», «150 г» — an entry's amount as a line under its name */
export function amountText(amount: number, portion: string, grams: number | null, unit: 'g' | 'ml' = 'g'): string {
	const u = unit === 'ml' ? 'мл' : 'г';
	if (!portion) return `${fmt(amount, 1)} ${u}`;
	const n = portion === 'шт' ? `${fmt(amount, 2)} шт` : amount === 1 ? iso(portion) : `${fmt(amount, 2)} × ${iso(portion)}`;
	return `${n}${grams ? ` · ${fmt(grams)} ${u}` : ''}`;
}
/** salt as a short note: under 0.1 g it is not worth a word */
export const saltText = (naMg: number | null) => {
	const g = saltG(naMg);
	return g === null || g < 0.1 ? null : `соль ${fmt(g, 1)} г`;
};

/** the nutrients per 100 g of an entry, from its own snapshot (an entry keeps what was true when it was written) */
export function per100Of(e: Nutrients & { grams: number | null }): Nutrients | null {
	if (!e.grams) return null;
	const out = empty();
	for (const k of NUTRIENT_KEYS) out[k] = e[k] === null ? null : (e[k]! / e.grams) * 100;
	return out;
}

/** an upper limit's state for the day: under 75% — fine, up to 100% — close, above — over (words, not colour alone) */
export type LimitState = 'ok' | 'near' | 'over';
export const limitState = (value: number | null, limit: number): LimitState => {
	const x = (value ?? 0) / limit;
	return x > 1 ? 'over' : x >= 0.75 ? 'near' : 'ok';
};
export const LIMIT_LABEL: Record<LimitState, string> = { ok: 'в норме', near: 'близко к пределу', over: 'сверх предела' };

// ── «Итог дня» ──────────────────────────────────────────────────────────────────────────────────────

/**
 * «Итог дня» (owner 10.12.2026): «какие еда дали мне наибольшее количество белков, витаминов, и тд. Я бы посмотрел и
 * сказал: ага, вот это круто — сохраняю (звёздочку)». The day's entries, gathered by food: who led each useful nutrient
 * and who brought the salt, the sugar, the saturated fat. A food's worth for the day — the sum of the shares of the daily
 * norms it gave (each capped at a whole norm), so a food that covers several nutrients rises above one that fills one.
 */
export const SUMMARY_GOOD = ['p', 'fib', 'k', 'ca', 'mg', 'fe', 'vc', 'vd', 'b12'] as const satisfies readonly NutrientKey[];
export const SUMMARY_LIMIT = ['na', 'sug', 'sat'] as const satisfies readonly NutrientKey[];

export interface SummaryShare {
	key: NutrientKey;
	value: number;
	/** % of the daily norm */
	pct: number;
}
export interface SummaryFood {
	/** the food to star; null — a quick entry (calories without a food) */
	ref: string | null;
	name: string;
	kcal: number;
	/** Σ of the shares of the daily norms, 1 — a whole norm */
	score: number;
	/** its best nutrients, from 5% of the norm, largest first */
	best: SummaryShare[];
}
export interface SummaryLeader {
	ref: string | null;
	name: string;
	value: number;
	/** its share of the day's total, % */
	share: number;
}
export interface SummaryNutrient {
	key: NutrientKey;
	label: string;
	unit: string;
	total: number;
	daily: number | null;
	pct: number | null;
	limit: boolean;
	top: SummaryLeader[];
}
export interface DaySummary {
	heroes: SummaryFood[];
	good: SummaryNutrient[];
	limits: SummaryNutrient[];
}

export function daySummary(entries: Entry[], dailyOf: (k: NutrientKey) => number | null, heroes = 6, leaders = 3): DaySummary {
	const foods = new Map<string, { ref: string | null; name: string; n: Nutrients }>();
	for (const e of entries) {
		const id = e.ref === 'quick' ? `quick:${e.name}` : e.ref;
		const f = foods.get(id) ?? { ref: e.ref === 'quick' ? null : e.ref, name: e.name, n: empty() };
		f.n = sum([f.n, e]);
		foods.set(id, f);
	}
	const list = [...foods.values()];
	const r1 = (x: number) => Math.round(x * 10) / 10;
	const nutrient = (key: NutrientKey): SummaryNutrient => {
		const info = NUTRIENTS.find((n) => n.key === key)!;
		const total = list.reduce((s, f) => s + (f.n[key] ?? 0), 0);
		const daily = dailyOf(key);
		const top = list
			.filter((f) => (f.n[key] ?? 0) > 0)
			.sort((a, b) => b.n[key]! - a.n[key]!)
			.slice(0, leaders)
			.map((f) => ({ ref: f.ref, name: f.name, value: r1(f.n[key]!), share: Math.round((f.n[key]! / total) * 100) }));
		return { key, label: info.label, unit: info.unit, total: r1(total), daily, pct: daily ? Math.round((total / daily) * 100) : null, limit: !!info.limit, top };
	};
	const worth = list
		.map((f) => {
			const shares = SUMMARY_GOOD.flatMap((key) => {
				const d = dailyOf(key);
				const v = f.n[key] ?? 0;
				return d && v > 0 ? [{ key, value: r1(v), pct: Math.round((v / d) * 100) }] : [];
			});
			const score = shares.reduce((s, x) => s + Math.min(1, x.pct / 100), 0);
			const best = shares.filter((x) => x.pct >= 5).sort((a, b) => b.pct - a.pct).slice(0, 3);
			return { ref: f.ref, name: f.name, kcal: Math.round(f.n.kcal ?? 0), score: Math.round(score * 100) / 100, best };
		})
		.filter((f) => f.best.length)
		.sort((a, b) => b.score - a.score)
		.slice(0, heroes);
	return {
		heroes: worth,
		good: SUMMARY_GOOD.map(nutrient).filter((n) => n.top.length),
		limits: SUMMARY_LIMIT.map(nutrient).filter((n) => n.top.length)
	};
}
