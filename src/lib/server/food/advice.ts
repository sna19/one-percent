import { eq, sql, type AnyColumn } from 'drizzle-orm';
import { addDays, type DateStr } from '../../dates.js';
import {
	ADVICE_GOALS,
	fmt,
	isAim,
	mealOf,
	NUTRIENTS,
	PRODUCE_G,
	saltG,
	tagsOf,
	type Advice,
	type AdviceCheck,
	type AdviceGoal,
	type Aim,
	type AdviceIcon,
	type AdviceItem,
	type AdviceStat,
	type Entry,
	type FoodView,
	type Meal,
	type Nutrients,
	type Recent,
	type Targets
} from '../../food.js';
import type { Db } from '../db.js';
import { foodAdvice } from '../schema.js';
import { everyday } from './catalog.js';

/**
 * «Что съесть» (owner 9.12.2026: «Я не знаю что скушать вечером, или утром… рекомендацию, которая будет учиться и
 * знать, посмотрит на калории и подберет исходя из того чего недостает… Для перекусов и сладкого к чаю ты должен
 * перехватить мое падение»). Ideas with a way to eat them; what the day lacks (fibre, protein, potassium, vegetables)
 * against the calories left picks among them; the owner's own habits and answers move them up or down.
 */
interface Idea {
	/** an everyday food's name */
	name?: string;
	/** or any food of the bank (an Israeli one), shown as `label` */
	ref?: string;
	label?: string;
	portion: string;
	amount?: number;
	icon: AdviceIcon;
	tip: string;
	/** the meals it suits; all when absent */
	meals?: Meal[];
	/** instead of the sweet: «Сладкое» */
	sweet?: true;
	/** what the numbers do not show: nitrates, omega-3… — each helps an aim (see GOOD) */
	good?: Good[];
}

/**
 * What a food does for the aims beyond its nutrients in the bank (owner 10.12.2026: «для сосудов и от давления мне нужна
 * соответствующая диета… для уменьшения сахара»). The evidence: dietary nitrate (beetroot, rocket, spinach) lowers
 * the pressure by a few mmHg; omega-3 of oily fish, the fats of olive oil and nuts (PREDIMED), the soluble fibre of oats
 * and legumes (LDL) and the polyphenols of berries are good for the vessels; legumes and whole grains raise the blood
 * sugar slowly; hibiscus tea lowers the pressure a little.
 */
type Good = 'nitrate' | 'omega3' | 'legume' | 'whole' | 'oats' | 'mufa' | 'berry' | 'hibiscus';
const GOOD: Record<Good, { text: string; aims: Partial<Record<Aim, number>> }> = {
	nitrate: { text: 'нитраты', aims: { bp: 1.2, vessels: 0.3 } },
	omega3: { text: 'омега-3', aims: { vessels: 1, bp: 0.1 } },
	legume: { text: 'медленные углеводы', aims: { sugar: 0.35, vessels: 0.25 } },
	whole: { text: 'цельное зерно', aims: { sugar: 0.2, vessels: 0.15 } },
	oats: { text: 'бета-глюкан', aims: { vessels: 0.45, sugar: 0.2 } },
	mufa: { text: 'полезные жиры', aims: { vessels: 0.3 } },
	berry: { text: 'полифенолы', aims: { vessels: 0.2 } },
	hibiscus: { text: 'для давления', aims: { bp: 0.5 } }
};

const MAIN: Meal[] = ['lunch', 'dinner'];
/** not for breakfast */
const LATER: Meal[] = ['lunch', 'dinner', 'snack'];
const IDEAS: Idea[] = [
	// fibre, from the vegetable shelf
	{ name: 'Кольраби', portion: 'шт', icon: 'leaf', tip: 'Почисть, нарежь соломкой и ешь сырой — хрустит как яблоко. Замена вечернему сладкому.', sweet: true, meals: LATER },
	{ name: 'Фенхель', portion: 'шт', icon: 'leaf', tip: 'Тонко нарежь в салат с лимоном и ложкой оливкового масла.', meals: MAIN },
	{ name: 'Перец сладкий', portion: 'шт', icon: 'carrot', tip: 'Сырой, полосками: около 3 г клетчатки и очень много витамина C.' },
	{ name: 'Цветная капуста', portion: 'стакан', amount: 2, icon: 'leaf', tip: '5 минут в микроволновке или в духовке со специями.', meals: MAIN },
	{ name: 'Капуста красная', portion: 'стакан', icon: 'salad', tip: 'Нарежь салат сразу на несколько дней — долго хранится.', meals: MAIN },
	{ name: 'Брокколи', portion: 'стакан', amount: 2, icon: 'leaf', tip: '5 минут на пару, сверху лимон.', meals: MAIN },
	{ name: 'Салат израильский', portion: 'тарелка', icon: 'salad', tip: 'Огурец, помидор, перец. Масло — отдельной записью.' },
	{ name: 'Морковь', portion: 'шт', amount: 2, icon: 'carrot', tip: 'Палочками — к хумусу или просто так.', meals: LATER },
	{ name: 'Шпинат', portion: 'стакан', amount: 2, icon: 'leaf', tip: 'Две горсти в омлет или салат: калий, магний и нитраты.', meals: MAIN, good: ['nitrate'] },
	{ name: 'Рукола', portion: 'горсть', amount: 2, icon: 'salad', tip: 'Две горсти из пакета (רוקט, уже помыта) — в салат или к любому блюду. Из всей зелени больше всего нитратов.', meals: MAIN, good: ['nitrate'] },
	{ name: 'Свёкла варёная', portion: 'шт', icon: 'carrot', tip: 'Из вакуума (סלק מבושל בוואקום) — готова: нарежь, лимон и ложка масла. Нитраты и калий.', meals: MAIN, good: ['nitrate'] },
	{ name: 'Помидоры черри', portion: 'стакан', icon: 'cherry', tip: 'Горсть черри к любому приёму — без ножа и доски.' },
	// legumes: fibre, protein and potassium at once
	{ name: 'Чечевица варёная', portion: 'стакан', icon: 'bean', tip: 'Красная варится за 15 минут: суп или гарнир. Клетчатка, белок и калий.', meals: MAIN, good: ['legume'] },
	{ name: 'Нут варёный', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'Из банки: промой — уйдёт и соль; в салат или запеки с паприкой.', meals: MAIN, good: ['legume'] },
	{ name: 'Фасоль белая варёная', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'В суп или салат с луком и петрушкой.', meals: MAIN, good: ['legume'] },
	{ name: 'Эдамаме', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'Из морозилки: 5 минут в кипятке — к чаю вместо снеков.', good: ['legume'] },
	{ name: 'Хумус', portion: 'порция', icon: 'bean', tip: 'С морковью и перцем вместо хлеба.', meals: LATER, good: ['legume'] },
	{ name: 'Тофу', portion: 'порция', icon: 'bean', tip: 'Обжарь кубиками с овощами и ложкой соевого соуса.', meals: MAIN },
	// grains and seeds, in the morning
	{ name: 'Овсянка на воде', portion: 'тарелка', icon: 'wheat', tip: 'С ягодами или тёртым яблоком вместо сахара. Овёс снижает «плохой» холестерин.', meals: ['breakfast'], good: ['oats', 'whole'] },
	{ name: 'Семена чиа', portion: 'ст. ложка', icon: 'nut', tip: 'Ложку в йогурт или овсянку — 4 г клетчатки.', meals: ['breakfast', 'snack'] },
	{ name: 'Хлеб цельнозерновой', portion: 'ломтик', amount: 2, icon: 'wheat', tip: 'Вместо белого: клетчатки втрое больше.', meals: ['breakfast', 'lunch'], good: ['whole'] },
	// nuts: natural, a handful
	{ name: 'Миндаль', portion: 'горсть', icon: 'nut', tip: 'Натуральный, не «פיצוחים קלויים» — жареные обычно солёные. Горсть, не больше.', good: ['mufa'] },
	{ name: 'Грецкий орех', portion: 'горсть', icon: 'nut', tip: 'Натуральные, горсть в день — они калорийные.', good: ['mufa', 'omega3'] },
	// protein
	{ name: 'Творог 5% (коттедж)', portion: 'баночка', amount: 0.5, icon: 'milk', tip: 'С огурцом и зеленью — или ложкой вечером: сытно надолго.' },
	{ name: 'Греческий йогурт 0%', portion: 'баночка', icon: 'milk', tip: 'С корицей или ягодами — белок без жира.' },
	{ name: 'Яйцо варёное', portion: 'шт', amount: 2, icon: 'egg', tip: 'Свари сразу несколько на 2–3 дня — перекус готов.' },
	{ name: 'Тунец консервированный в воде', portion: 'банка', icon: 'fish', tip: 'В салат с овощами или на хлебец.' },
	{ ref: 'moh:532', label: 'Белый сыр 5%', portion: 'כף', amount: 3, icon: 'milk', tip: 'גבינה לבנה 5% вместо коттеджа: соли меньше, белок тот же. С огурцом и зеленью.' },
	{ ref: 'moh:520', label: 'Творог без соли', portion: 'כף', amount: 4, icon: 'milk', tip: 'טבורוג без добавленной соли: 22 г белка — с ягодами или с зеленью и чесноком.' },
	{ name: 'Сардины в масле', portion: 'банка', icon: 'fish', tip: 'На хлебец с лимоном: омега-3 и кальций из косточек. Банка солоновата — раз в неделю.', meals: LATER, good: ['omega3'] },
	{ name: 'Скумбрия', portion: 'филе', icon: 'fish', tip: 'Филе 15 минут в духовке с лимоном — рыба, где омега-3 больше всего.', meals: MAIN, good: ['omega3'] },
	{ name: 'Куриная грудка (готовая)', portion: 'порция', icon: 'drumstick', tip: 'Запеки сразу на 2–3 дня вперёд.', meals: MAIN },
	{ name: 'Индейка грудка', portion: 'порция', icon: 'drumstick', tip: 'На сковороде 10 минут, с овощами.', meals: MAIN },
	{ name: 'Лосось (готовый)', portion: 'филе', icon: 'fish', tip: '15 минут в духовке: белок, калий и омега-3.', meals: MAIN, good: ['omega3'] },
	{ name: 'Кефир', portion: 'стакан', icon: 'milk', tip: 'Вечером вместо сладкого: белок и кальций.' },
	// potassium
	{ name: 'Картофель печёный', portion: 'шт средняя', icon: 'carrot', tip: 'Печёный в кожуре — калий для давления, без соли.', meals: MAIN },
	{ name: 'Батат печёный', portion: 'шт', icon: 'carrot', tip: 'Сладкий сам по себе: 25 минут в духовке.', meals: MAIN },
	{ name: 'Авокадо', portion: 'половина', icon: 'leaf', tip: 'Пол-авокадо на хлеб вместо масла или сыра.', good: ['mufa'] },
	{ name: 'Банан', portion: 'шт', icon: 'banana', tip: 'Калий для давления — к чаю вместо печенья.', sweet: true },
	// instead of the sweet
	{ name: 'Финики с орехами', portion: '2 финика и 2 ореха', icon: 'candy', tip: 'Сладко, но с клетчаткой — и без сахара сверху.', sweet: true },
	{ name: 'Греческий йогурт с ягодами', portion: 'баночка', icon: 'cherry', tip: 'Сладость ягод и белок — сытость надолго.', sweet: true, good: ['berry'] },
	{ name: 'Яблоко с тхиной', portion: 'порция', icon: 'apple', tip: 'Дольками, макать в тхину: хрустит, сладко, сытно.', sweet: true, good: ['mufa'] },
	{ name: 'Виноград', portion: 'стакан', icon: 'grape', tip: 'Замороженный — как конфеты, и ешь медленнее.', sweet: true },
	{ name: 'Шоколад тёмный', portion: 'долька', amount: 2, icon: 'candy', tip: 'Две дольки 70% к чаю — вместо плитки.', sweet: true },
	{ name: 'Попкорн', portion: 'стакан', amount: 3, icon: 'wheat', tip: 'Без масла: большая миска, мало калорий.', sweet: true },
	{ name: 'Груша', portion: 'шт', icon: 'apple', tip: 'Сладкая, и 6 г клетчатки в одной.', sweet: true },
	{ name: 'Малина', portion: 'стакан', icon: 'cherry', tip: 'Замороженная — к чаю или в йогурт.', sweet: true, good: ['berry'] },
	{ name: 'Мандарин', portion: 'шт', amount: 2, icon: 'citrus', tip: 'Два клементина (קלמנטינות) — десерт вместо суфганийот: витамин C и сладость.', sweet: true },
	{ name: 'Чай каркаде', portion: 'чашка', icon: 'cup', tip: 'Кислый красный чай (תה היביסקוס) — горячий или холодный; две-три чашки в день немного снижают давление. Вечером вместо сладкого.', sweet: true, good: ['hibiscus'] },
	{ name: 'Яблоко', portion: 'шт', icon: 'apple', tip: 'С кожурой — в ней клетчатка.', sweet: true },
	{ name: 'Киви', portion: 'шт', amount: 2, icon: 'citrus', tip: 'Два киви — витамин C на день.', sweet: true }
];

type Lack = 'fib' | 'p' | 'k' | 'produce';
const LACKS: Record<Lack, { goal: AdviceGoal; label: string; of: string; unit: string; w: number }> = {
	fib: { goal: 'fiber', label: 'Клетчатка', of: 'клетчатки', unit: 'г', w: 1 },
	p: { goal: 'protein', label: 'Белок', of: 'белка', unit: 'г', w: 1 },
	k: { goal: 'k', label: 'Калий', of: 'калия', unit: 'мг', w: 0.7 },
	produce: { goal: 'fiber', label: 'Овощи и фрукты', of: 'овощей и фруктов', unit: 'г', w: 0.5 }
};
const GOAL_LACK: Partial<Record<AdviceGoal, Lack>> = { fiber: 'fib', protein: 'p', k: 'k' };

const ICON_OF_GROUP: Record<string, AdviceIcon> = {
	Овощи: 'carrot',
	'Фрукты и ягоды': 'apple',
	Бобовые: 'bean',
	'Яйца и молочное': 'milk',
	'Мясо и птица': 'drumstick',
	'Рыба и морепродукты': 'fish',
	'Орехи и семена': 'nut',
	'Крупы, хлеб, макароны': 'wheat',
	'Сладкое и снеки': 'candy'
};

export interface AdviceInput {
	date: DateStr;
	today: DateStr;
	hour: number;
	entries: Entry[];
	totals: Nutrients;
	produceG: number;
	targets: Targets;
	recent: Recent[];
	foodOf: (ref: string) => FoodView | null;
	/** what was written in the 7 days up to the date: fish twice a week */
	week: { date: DateStr; ref: string; name: string }[];
}

type Candidate = AdviceItem & { per100: Nutrients; produce: boolean; meals?: Meal[]; sweet: boolean; times: number; good: Good[] };

/** the everyday foods that are vegetables or fruit count towards «овощи и фрукты» */
const isProduce = (group: string | null) => group === 'Овощи' || group === 'Фрукты и ягоды';

function candidates(x: Pick<AdviceInput, 'foodOf' | 'recent'>): Candidate[] {
	const byName = new Map(everyday().map((f) => [f.name, f]));
	const out = new Map<string, Candidate>();
	const make = (f: FoodView, amount: number, portion: string, tip: string, icon: AdviceIcon, extra: Partial<Candidate> = {}): Candidate | null => {
		const per = portion ? f.portions.find((p) => p.label === portion)?.grams : 1;
		if (!per) return null;
		const grams = Math.round(amount * per * 10) / 10;
		return {
			ref: f.ref,
			name: f.name,
			amount,
			portion,
			grams,
			kcal: Math.round(((f.per100.kcal ?? 0) * grams) / 100),
			gains: [],
			tip,
			icon,
			tags: tagsOf(f.per100, f.kind),
			mine: false,
			per100: f.per100,
			produce: isProduce(f.group),
			sweet: false,
			times: 0,
			good: [],
			...extra
		};
	};
	for (const i of IDEAS) {
		const ref = i.ref ?? (i.name ? byName.get(i.name)?.ref : undefined);
		const view = ref ? x.foodOf(ref) : null;
		const c = view && make(view, i.amount ?? 1, i.portion, i.tip, i.icon, { meals: i.meals, sweet: !!i.sweet, good: i.good ?? [], ...(i.label ? { name: i.label } : {}) });
		if (c) out.set(c.ref, c);
	}
	// what the owner eats often is an idea too: the advice learns his own food
	for (const r of x.recent) {
		if (r.ref === 'quick') continue;
		const known = out.get(r.ref);
		if (known) {
			known.mine = true;
			known.times = r.times;
			continue;
		}
		if (r.times < 2) continue;
		const f = x.foodOf(r.ref);
		const c = f && make(f, r.amount, r.portion, `Вы это едите: ${r.times} раз за 3 месяца.`, ICON_OF_GROUP[f.group ?? ''] ?? 'soup', { mine: true, times: r.times });
		if (c) out.set(c.ref, c);
	}
	return [...out.values()];
}

/** the mentor's ideas as foods (for the shopping list): what each gives per portion, and what it does beyond the numbers */
export const ideaFoods = (foodOf: AdviceInput['foodOf']) => candidates({ foodOf, recent: [] });
export { FISH, NITRATE };

const targetOf = (k: Lack, t: Targets) => (k === 'fib' ? t.fib : k === 'p' ? (t.p ?? 60) : k === 'k' ? t.k : PRODUCE_G);
const haveOf = (k: Lack, x: AdviceInput) => (k === 'produce' ? x.produceG : (x.totals[k] ?? 0));
const gainOf = (k: Lack, c: Candidate) => (k === 'produce' ? (c.produce ? c.grams : 0) : ((c.per100[k] ?? 0) * c.grams) / 100);

/** what is still missing today, the most first: only what is under three quarters of its target */
function lacksOf(x: AdviceInput) {
	return (Object.keys(LACKS) as Lack[])
		.map((k) => {
			const target = targetOf(k, x.targets);
			const have = haveOf(k, x);
			return { k, target, have, missing: Math.max(0, target - have), share: Math.max(0, 1 - have / target) };
		})
		.filter((l) => l.share > 0.25)
		.sort((a, b) => b.share * LACKS[b.k].w - a.share * LACKS[a.k].w);
}

/** the foods of the day that gave most of a nutrient */
function topOf(k: Lack | 'sug', x: AdviceInput): AdviceStat['top'] {
	const m = new Map<string, number>();
	for (const e of x.entries) {
		const v = k === 'produce' ? 0 : (e[k] ?? 0);
		if (v > 0) m.set(e.name, (m.get(e.name) ?? 0) + v);
	}
	return [...m]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 3)
		.map(([name, value]) => ({ name, value: Math.round(value * 10) / 10 }));
}

/** a food for an aim, per its portion: what its nutrients do, what it does beyond them, its calories */
function aimScore(aim: Aim, c: Candidate): number {
	const a = (k: keyof Nutrients) => ((c.per100[k] ?? 0) * c.grams) / 100;
	const fib = Math.min(a('fib'), 8);
	let s: number;
	if (aim === 'bp') {
		// DASH: potassium, magnesium, calcium, fibre — and, most of all, little sodium
		s = a('k') / 1000 + a('mg') / 100 + a('ca') / 600 + fib / 10 - a('na') / 400;
	} else if (aim === 'vessels') {
		// fibre; saturated fat counts against, but not in fish, nuts, olive oil, avocado — their fats are the good ones
		s = fib / 6 - a('na') / 1500 - (c.good.includes('omega3') || c.good.includes('mufa') ? 0 : a('sat') / 4);
	} else {
		// slow sugar: fibre and protein for it, sugar and starch against (whole fruit's sugar counts less)
		const starch = Math.max(0, a('c') - a('fib') - a('sug'));
		s = fib / 6 + a('p') / 25 - (c.produce ? a('sug') / 40 : a('sug') / 8) - (c.good.includes('legume') ? 0 : starch / 60);
	}
	for (const g of c.good) s += GOOD[g].aims[aim] ?? 0;
	return s - c.kcal / 1500;
}

/** what an idea gives an aim, in words: «нитраты · +420 мг калия» */
function aimGains(aim: Aim, c: Candidate): AdviceItem['gains'] {
	const a = (k: keyof Nutrients) => ((c.per100[k] ?? 0) * c.grams) / 100;
	const out: AdviceItem['gains'] = [];
	const add = (key: string, value: number, min: number, text: string) => value >= min && out.push({ key, value, text });
	if (aim === 'bp') {
		add('k', a('k'), 150, `+${fmt(a('k'))} мг калия`);
		add('mg', a('mg'), 40, `+${fmt(a('mg'))} мг магния`);
	} else {
		add('fib', a('fib'), 1.5, gainText('fib', a('fib')));
		if (aim === 'sugar') add('p', a('p'), 5, gainText('p', a('p')));
	}
	for (const g of c.good) if (GOOD[g].aims[aim]) out.unshift({ key: g, value: 1, text: GOOD[g].text });
	return out.slice(0, 3);
}

const NITRATE = /свёкл|свекл|рукол|руккол|шпинат|сельдер|мангольд|סלק|רוקט|תרד|סלרי|arugula|spinach|beet/i;
const FISH = /лосос|сёмг|семг|скумбр|сардин|сельд|форел|тунец|треск|рыб|דג|סלמון|מקרל|סרדין|טונה|פורל|הרינג|salmon|tuna|sardine|mackerel|fish/i;
const greensOf = (x: AdviceInput) => x.entries.filter((e) => NITRATE.test(e.name)).length;
const fishDaysOf = (x: AdviceInput) => new Set(x.week.filter((e) => FISH.test(e.name)).map((e) => e.date)).size;
const MG_DAILY = NUTRIENTS.find((n) => n.key === 'mg')?.daily ?? 400;

/** an aim's day: the few numbers that matter for it, each against its limit or target */
function checksOf(aim: Aim, x: AdviceInput): AdviceCheck[] {
	const t = x.targets;
	const tot = x.totals;
	const line = (label: string, value: number, target: number, unit: string, limit: boolean, digits: number, note?: string): AdviceCheck => ({
		label,
		value: Math.round(value * 10 ** digits) / 10 ** digits,
		target: Math.round(target * 10 ** digits) / 10 ** digits,
		unit,
		limit,
		digits,
		state: limit ? (value <= target * 0.8 ? 'good' : value <= target ? 'near' : 'over') : value >= target * 0.9 ? 'good' : value >= target * 0.5 ? 'near' : 'low',
		...(note ? { note } : {})
	});
	if (aim === 'bp') {
		const greens = greensOf(x);
		return [
			line('Соль', saltG(tot.na ?? 0) ?? 0, saltG(t.na) ?? 5, 'г', true, 1),
			line('Калий', tot.k ?? 0, t.k, 'мг', false, 0),
			line('Магний', tot.mg ?? 0, MG_DAILY, 'мг', false, 0),
			line('Зелень и свёкла', greens, 1, 'порц.', false, 0, 'рукола, шпинат, свёкла — нитраты')
		];
	}
	if (aim === 'vessels') {
		const fishDays = fishDaysOf(x);
		return [
			line('Насыщенные жиры', tot.sat ?? 0, ((t.kcal ?? 2000) * 0.1) / 9, 'г', true, 0, 'меньше 10% калорий'),
			line('Клетчатка', tot.fib ?? 0, t.fib, 'г', false, 0),
			line('Рыба', fishDays, 2, 'дн.', false, 0, 'за 7 дней'),
			line('Овощи и фрукты', x.produceG, PRODUCE_G, 'г', false, 0)
		];
	}
	// free sugar: not of whole fruit and vegetables, not of plain milk
	const free = x.entries.reduce((n, e) => {
		const f = x.foodOf(e.ref);
		const natural = f?.kind === 'produce' || (f?.group === 'Яйца и молочное' && !e.tags?.includes('sweet'));
		return n + (natural ? 0 : (e.sug ?? 0));
	}, 0);
	return [
		line('Сахар добавленный', free, 25, 'г', true, 0, 'кроме фруктов и молока'),
		line('Клетчатка', tot.fib ?? 0, t.fib, 'г', false, 0),
		line('Белок', tot.p ?? 0, t.p ?? 60, 'г', false, 0)
	];
}

const AIM_TITLE: Record<Aim, string> = {
	bp: 'Для давления: меньше соли, больше калия и зелени',
	vessels: 'Для сосудов: рыба, бобовые, овёс, оливковое масло, орехи',
	sugar: 'Для сахара: клетчатка и белок, меньше сладкого и белой муки'
};

/** less than this is not worth a word */
const MIN_GAIN: Record<Lack, number> = { fib: 1.5, p: 5, k: 150, produce: 80 };
const gainText = (k: Lack, v: number) => `+${fmt(v, k === 'k' || k === 'produce' || v >= 10 ? 0 : 1)} ${LACKS[k].unit} ${LACKS[k].of}`;

/** how often a food was taken from this button */
const takenFor = (l: { byGoal: string } | undefined, goal: AdviceGoal): number => {
	try {
		return l ? ((JSON.parse(l.byGoal) as Record<string, number>)[goal] ?? 0) : 0;
	} catch {
		return 0;
	}
};

export function adviceOf(db: Db, x: AdviceInput, goal: AdviceGoal = 'now', limit = 3): Advice {
	const t = x.targets;
	const left = t.kcal ? Math.round(t.kcal - (x.totals.kcal ?? 0)) : null;
	const lacks = lacksOf(x);
	const meal = mealOf(x.hour);
	const learned = new Map(db.select().from(foodAdvice).all().map((r) => [r.ref, r]));
	const eaten = new Set(x.entries.map((e) => e.ref));
	const focus = GOAL_LACK[goal];
	const aim = isAim(goal) ? goal : null;
	const light = left !== null && left < 150;
	const fishDays = fishDaysOf(x);
	const greens = greensOf(x);

	const scored = candidates(x).flatMap((c) => {
		const l = learned.get(c.ref);
		if (l?.restUntil && l.restUntil > x.today) return [];
		if (goal === 'sweet' && !c.sweet) return [];
		let s = 0;
		if (goal === 'sweet') {
			// sweet, but with fibre or protein and few calories
			const sugar = ((c.per100.sug ?? 0) * c.grams) / 100;
			s = 1 + Math.min(sugar, 15) / 25 + gainOf('fib', c) / 6 + gainOf('p', c) / 15 - c.kcal / 250 + 0.3 * Math.max(0, aimScore('bp', c));
			// in the evening, a cup of tea first
			if (x.hour >= 18 && c.good.includes('hibiscus')) s += 1.5;
		} else if (aim) {
			// the aim alone (owner 10.12.2026: «при смене кнопок я получаю те же результаты — застряли на том, что
			// недостаёт сегодня»): what the day lacks is «Сейчас»; here only the aim's own week counts — no fish this
			// week brings the fish up, no greens today — the greens
			s = aimScore(aim, c) + (aim === 'vessels' && fishDays < 2 && c.good.includes('omega3') ? 0.6 : 0) + (aim === 'bp' && !greens && c.good.includes('nitrate') ? 0.6 : 0);
			if (s < 0.15) return [];
		} else if (focus) {
			// the nutrient asked for alone, per its calories a little: a portion rich in it and light comes first
			if (gainOf(focus, c) < MIN_GAIN[focus]) return [];
			s = gainOf(focus, c) / targetOf(focus, t) - c.kcal / 3000;
		} else {
			for (const lk of lacks) s += (LACKS[lk.k].w * lk.share * Math.min(gainOf(lk.k, c), lk.missing)) / lk.target;
			// nothing lacks: something light and good
			if (!lacks.length) s = 0.2 + (gainOf('fib', c) + gainOf('p', c) / 3) / 30;
			// the owner's aims — pressure, vessels, sugar — weigh every pick
			s += 0.1 * (aimScore('bp', c) + aimScore('vessels', c) + aimScore('sugar', c));
		}
		if (s <= 0) return [];
		// what fits the calories left; when they are spent, only the near-free
		if (left !== null && c.kcal > Math.max(left, 0) + 40) s *= 0.25;
		if (light && c.kcal > 80) s *= 0.2;
		for (const tag of c.tags) if ((tag === 'salty' || tag === 'fatty' || (tag === 'sweet' && goal !== 'sweet'))) s *= 0.6;
		if (c.meals && !c.meals.includes(meal)) s *= 0.35;
		if (eaten.has(c.ref)) s *= 0.3;
		// learning: taken from the advice — up; put off — down; eaten often — up a little. «Сейчас» learns from every
		// button; another button only from itself — a food taken for the vessels must not lead the protein
		s *= 1 + 0.25 * Math.min(goal === 'now' ? (l?.taken ?? 0) : takenFor(l, goal), 4);
		s *= 0.75 ** Math.min(l?.skipped ?? 0, 5);
		s *= 1 + 0.08 * Math.min(c.times, 6);
		return [{ c, s }];
	});

	// variety: of two alike (two raw vegetables, two legumes) the second steps back
	const picked: typeof scored = [];
	const rest = [...scored];
	while (picked.length < limit && rest.length) {
		const alike = (c: Candidate) => Math.min(2, picked.filter((p) => p.c.icon === c.icon).length);
		rest.sort((a, b) => b.s * 0.55 ** alike(b.c) - a.s * 0.55 ** alike(a.c));
		picked.push(rest.shift()!);
	}
	const items = picked
		.map(({ c }) => {
			const { per100: _, produce: __, meals: ___, sweet: ____, times: _____, good: ______, ...item } = c;
			if (aim) return { ...item, gains: aimGains(aim, c) };
			const keys: Lack[] = focus ? [focus, ...(['fib', 'p', 'k'] as Lack[]).filter((k) => k !== focus)] : ['fib', 'p', 'k', 'produce'];
			const gains = keys
				.map((k) => ({ key: k, value: gainOf(k, c) }))
				.filter((g) => g.value >= MIN_GAIN[g.key])
				.slice(0, 2)
				.map((g) => ({ ...g, text: gainText(g.key, g.value) }));
			const extra = c.good.slice(0, gains.length < 2 ? 1 : 0).map((g) => ({ key: g, value: 1, text: GOOD[g].text }));
			return { ...item, gains: [...gains, ...extra] };
		});

	const lackChips = lacks.slice(0, 3).map((l) => ({ goal: LACKS[l.k].goal, text: `${LACKS[l.k].label} −${fmt(l.missing, l.k === 'k' || l.k === 'produce' || l.missing >= 10 ? 0 : 1)} ${LACKS[l.k].unit}` }));
	let title: string;
	let note: string | null = null;
	let stat: AdviceStat | null = null;
	if (aim) {
		title = AIM_TITLE[aim];
		note = left === null ? null : left > 0 ? `Осталось ${fmt(left)} ккал — подбор с их учётом.` : 'Норма калорий набрана — сверху то, что почти без калорий.';
	} else if (goal === 'sweet') {
		title = 'Хочется сладкого?';
		note =
			x.hour >= 18
				? 'Вечером тяга к сладкому — чаще усталость или голод. Сначала стакан воды или чай, потом одно из этого: сладко, но не провал.'
				: 'Сладко, но с клетчаткой или белком — без скачка сахара:';
		stat = { key: 'sug', label: 'Сахара сегодня', value: Math.round(x.totals.sug ?? 0), target: null, unit: 'г', top: topOf('sug', x) };
	} else if (focus) {
		const target = targetOf(focus, t);
		const have = haveOf(focus, x);
		title = `${LACKS[focus].label}: ${fmt(have, focus === 'k' || have >= 10 ? 0 : 1)} из ${fmt(target)} ${LACKS[focus].unit}`;
		note = left === null ? null : left > 0 ? `Осталось ${fmt(left)} ккал — подбор с их учётом.` : 'Норма калорий набрана — сверху то, что почти без калорий.';
		stat = { key: focus, label: LACKS[focus].label, value: Math.round(have * 10) / 10, target, unit: LACKS[focus].unit, top: topOf(focus, x) };
	} else if (left === null) {
		title = 'Что съесть сейчас';
		note = lacks.length ? `Не хватает ${lacks.map((l) => LACKS[l.k].of).join(', ')}.` : 'Задайте рост, вес и цель в «Вес и цели» — подбор учтёт калории.';
	} else if (left <= 0) {
		title = 'Норма калорий набрана';
		note = 'Если голодно — то, что почти без калорий:';
	} else {
		title = `Осталось ${fmt(left)} ккал`;
		note = lacks.length ? `Не хватает ${lacks.map((l) => LACKS[l.k].of).join(', ')} — вот что это закроет:` : 'Всего хватает — вот лёгкое и полезное:';
	}
	return { goal, title, note, left, lacks: lackChips, stat, checks: aim ? checksOf(aim, x) : [], items };
}

/** taken from the advice: offered more */
export function adviceTaken(db: Db, ref: string, goal?: unknown) {
	const g = ADVICE_GOALS.some((x) => x.key === goal) ? (goal as AdviceGoal) : null;
	const cur = db.select().from(foodAdvice).where(eq(foodAdvice.ref, ref)).get();
	const byGoal: Record<string, number> = cur ? JSON.parse(cur.byGoal) : {};
	if (g) byGoal[g] = (byGoal[g] ?? 0) + 1;
	db.insert(foodAdvice)
		.values({ ref, taken: 1, byGoal: JSON.stringify(byGoal) })
		.onConflictDoUpdate({ target: foodAdvice.ref, set: { taken: sqlPlus(foodAdvice.taken), byGoal: JSON.stringify(byGoal), restUntil: null } })
		.run();
}

/** «не сейчас»: rests three days, and comes up less */
export function adviceSkipped(db: Db, ref: string, today: DateStr) {
	const restUntil = addDays(today, 3);
	db.insert(foodAdvice)
		.values({ ref, skipped: 1, restUntil })
		.onConflictDoUpdate({ target: foodAdvice.ref, set: { skipped: sqlPlus(foodAdvice.skipped), restUntil } })
		.run();
}

const sqlPlus = (c: AnyColumn) => sql`${c} + 1`;
