import { sql, type AnyColumn } from 'drizzle-orm';
import { addDays, type DateStr } from '../../dates.js';
import {
	fmt,
	mealOf,
	PRODUCE_G,
	tagsOf,
	type Advice,
	type AdviceGoal,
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
	name: string;
	portion: string;
	amount?: number;
	icon: AdviceIcon;
	tip: string;
	/** the meals it suits; all when absent */
	meals?: Meal[];
	/** instead of the sweet: «Сладкое» */
	sweet?: true;
}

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
	{ name: 'Шпинат', portion: 'стакан', amount: 2, icon: 'leaf', tip: 'Две горсти в омлет или салат: калий и магний.', meals: MAIN },
	// legumes: fibre, protein and potassium at once
	{ name: 'Чечевица варёная', portion: 'стакан', icon: 'bean', tip: 'Красная варится за 15 минут: суп или гарнир. Клетчатка, белок и калий.', meals: MAIN },
	{ name: 'Нут варёный', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'Из банки: промой, в салат или запеки с паприкой.', meals: MAIN },
	{ name: 'Фасоль белая варёная', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'В суп или салат с луком и петрушкой.', meals: MAIN },
	{ name: 'Эдамаме', portion: 'стакан', amount: 0.5, icon: 'bean', tip: 'Из морозилки: 5 минут в кипятке — к чаю вместо снеков.' },
	{ name: 'Хумус', portion: 'порция', icon: 'bean', tip: 'С морковью и перцем вместо хлеба.', meals: LATER },
	{ name: 'Тофу', portion: 'порция', icon: 'bean', tip: 'Обжарь кубиками с овощами и ложкой соевого соуса.', meals: MAIN },
	// grains and seeds, in the morning
	{ name: 'Овсянка на воде', portion: 'тарелка', icon: 'wheat', tip: 'С ягодами или тёртым яблоком вместо сахара.', meals: ['breakfast'] },
	{ name: 'Семена чиа', portion: 'ст. ложка', icon: 'nut', tip: 'Ложку в йогурт или овсянку — 4 г клетчатки.', meals: ['breakfast', 'snack'] },
	{ name: 'Хлеб цельнозерновой', portion: 'ломтик', amount: 2, icon: 'wheat', tip: 'Вместо белого: клетчатки втрое больше.', meals: ['breakfast', 'lunch'] },
	// nuts: natural, a handful
	{ name: 'Миндаль', portion: 'горсть', icon: 'nut', tip: 'Натуральный, не «פיצוחים קלויים» — жареные обычно солёные. Горсть, не больше.' },
	{ name: 'Грецкий орех', portion: 'горсть', icon: 'nut', tip: 'Натуральные, горсть в день — они калорийные.' },
	// protein
	{ name: 'Творог 5% (коттедж)', portion: 'баночка', amount: 0.5, icon: 'milk', tip: 'С огурцом и зеленью — или ложкой вечером: сытно надолго.' },
	{ name: 'Греческий йогурт 0%', portion: 'баночка', icon: 'milk', tip: 'С корицей или ягодами — белок без жира.' },
	{ name: 'Яйцо варёное', portion: 'шт', amount: 2, icon: 'egg', tip: 'Свари сразу несколько на 2–3 дня — перекус готов.' },
	{ name: 'Тунец консервированный в воде', portion: 'банка', icon: 'fish', tip: 'В салат с овощами или на хлебец.' },
	{ name: 'Куриная грудка (готовая)', portion: 'порция', icon: 'drumstick', tip: 'Запеки сразу на 2–3 дня вперёд.', meals: MAIN },
	{ name: 'Индейка грудка', portion: 'порция', icon: 'drumstick', tip: 'На сковороде 10 минут, с овощами.', meals: MAIN },
	{ name: 'Лосось (готовый)', portion: 'филе', icon: 'fish', tip: '15 минут в духовке: белок, калий и омега-3.', meals: MAIN },
	{ name: 'Кефир', portion: 'стакан', icon: 'milk', tip: 'Вечером вместо сладкого: белок и кальций.' },
	// potassium
	{ name: 'Картофель печёный', portion: 'шт средняя', icon: 'carrot', tip: 'Печёный в кожуре — калий для давления, без соли.', meals: MAIN },
	{ name: 'Батат печёный', portion: 'шт', icon: 'carrot', tip: 'Сладкий сам по себе: 25 минут в духовке.', meals: MAIN },
	{ name: 'Авокадо', portion: 'половина', icon: 'leaf', tip: 'Пол-авокадо на хлеб вместо масла.' },
	{ name: 'Банан', portion: 'шт', icon: 'banana', tip: 'Калий для давления — к чаю вместо печенья.', sweet: true },
	// instead of the sweet
	{ name: 'Финики с орехами', portion: '2 финика и 2 ореха', icon: 'candy', tip: 'Сладко, но с клетчаткой — и без сахара сверху.', sweet: true },
	{ name: 'Греческий йогурт с ягодами', portion: 'баночка', icon: 'cherry', tip: 'Сладость ягод и белок — сытость надолго.', sweet: true },
	{ name: 'Яблоко с тхиной', portion: 'порция', icon: 'apple', tip: 'Дольками, макать в тхину: хрустит, сладко, сытно.', sweet: true },
	{ name: 'Виноград', portion: 'стакан', icon: 'grape', tip: 'Замороженный — как конфеты, и ешь медленнее.', sweet: true },
	{ name: 'Шоколад тёмный', portion: 'долька', amount: 2, icon: 'candy', tip: 'Две дольки 70% к чаю — вместо плитки.', sweet: true },
	{ name: 'Попкорн', portion: 'стакан', amount: 3, icon: 'wheat', tip: 'Без масла: большая миска, мало калорий.', sweet: true },
	{ name: 'Груша', portion: 'шт', icon: 'apple', tip: 'Сладкая, и 6 г клетчатки в одной.', sweet: true },
	{ name: 'Малина', portion: 'стакан', icon: 'cherry', tip: 'Замороженная — к чаю или в йогурт.', sweet: true },
	{ name: 'Мандарин', portion: 'шт', amount: 2, icon: 'citrus', tip: 'Два мандарина — витамин C и сладость.', sweet: true },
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
}

type Candidate = AdviceItem & { per100: Nutrients; produce: boolean; meals?: Meal[]; sweet: boolean; times: number };

/** the everyday foods that are vegetables or fruit count towards «овощи и фрукты» */
const isProduce = (group: string | null) => group === 'Овощи' || group === 'Фрукты и ягоды';

function candidates(x: AdviceInput): Candidate[] {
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
			...extra
		};
	};
	for (const i of IDEAS) {
		const f = byName.get(i.name);
		const view = f && x.foodOf(f.ref);
		const c = view && make(view, i.amount ?? 1, i.portion, i.tip, i.icon, { meals: i.meals, sweet: !!i.sweet });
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

/** less than this is not worth a word */
const MIN_GAIN: Record<Lack, number> = { fib: 1.5, p: 5, k: 150, produce: 80 };
const gainText = (k: Lack, v: number) => `+${fmt(v, k === 'k' || k === 'produce' || v >= 10 ? 0 : 1)} ${LACKS[k].unit} ${LACKS[k].of}`;

export function adviceOf(db: Db, x: AdviceInput, goal: AdviceGoal = 'now', limit = 3): Advice {
	const t = x.targets;
	const left = t.kcal ? Math.round(t.kcal - (x.totals.kcal ?? 0)) : null;
	const lacks = lacksOf(x);
	const meal = mealOf(x.hour);
	const learned = new Map(db.select().from(foodAdvice).all().map((r) => [r.ref, r]));
	const eaten = new Set(x.entries.map((e) => e.ref));
	const focus = GOAL_LACK[goal];
	const light = left !== null && left < 150;

	const scored = candidates(x).flatMap((c) => {
		const l = learned.get(c.ref);
		if (l?.restUntil && l.restUntil > x.today) return [];
		if (goal === 'sweet' && !c.sweet) return [];
		let s = 0;
		if (goal === 'sweet') {
			// sweet, but with fibre or protein and few calories
			const sugar = ((c.per100.sug ?? 0) * c.grams) / 100;
			s = 1 + Math.min(sugar, 15) / 25 + gainOf('fib', c) / 6 + gainOf('p', c) / 15 - c.kcal / 250;
		} else if (focus) {
			// the nutrient asked for first; the others only tip the balance
			if (gainOf(focus, c) < MIN_GAIN[focus]) return [];
			s = gainOf(focus, c) / targetOf(focus, t);
			for (const lk of lacks) if (lk.k !== focus && lk.k !== 'produce') s += (0.05 * Math.min(gainOf(lk.k, c), lk.missing)) / lk.target;
		} else {
			for (const lk of lacks) s += (LACKS[lk.k].w * lk.share * Math.min(gainOf(lk.k, c), lk.missing)) / lk.target;
			// nothing lacks: something light and good
			if (!lacks.length) s = 0.2 + (gainOf('fib', c) + gainOf('p', c) / 3) / 30;
		}
		if (s <= 0) return [];
		// what fits the calories left; when they are spent, only the near-free
		if (left !== null && c.kcal > Math.max(left, 0) + 40) s *= 0.25;
		if (light && c.kcal > 80) s *= 0.2;
		for (const tag of c.tags) if ((tag === 'salty' || tag === 'fatty' || (tag === 'sweet' && goal !== 'sweet'))) s *= 0.6;
		if (c.meals && !c.meals.includes(meal)) s *= 0.35;
		if (eaten.has(c.ref)) s *= 0.3;
		// learning: taken from the advice — up; put off — down; eaten often — up a little
		s *= 1 + 0.25 * Math.min(l?.taken ?? 0, 4);
		s *= 0.75 ** Math.min(l?.skipped ?? 0, 5);
		s *= 1 + 0.08 * Math.min(c.times, 6);
		return [{ c, s }];
	});

	// variety: of two alike (two raw vegetables, two legumes) the second steps back
	const picked: typeof scored = [];
	const rest = [...scored];
	while (picked.length < limit && rest.length) {
		const alike = (c: Candidate) => picked.filter((p) => p.c.icon === c.icon).length;
		rest.sort((a, b) => b.s * 0.55 ** alike(b.c) - a.s * 0.55 ** alike(a.c));
		picked.push(rest.shift()!);
	}
	const items = picked
		.map(({ c }) => {
			const keys: Lack[] = focus ? [focus, ...(['fib', 'p', 'k'] as Lack[]).filter((k) => k !== focus)] : ['fib', 'p', 'k', 'produce'];
			const gains = keys
				.map((k) => ({ key: k, value: gainOf(k, c) }))
				.filter((g) => g.value >= MIN_GAIN[g.key])
				.slice(0, 2)
				.map((g) => ({ ...g, text: gainText(g.key, g.value) }));
			const { per100: _, produce: __, meals: ___, sweet: ____, times: _____, ...item } = c;
			return { ...item, gains };
		});

	const lackChips = lacks.slice(0, 3).map((l) => ({ goal: LACKS[l.k].goal, text: `${LACKS[l.k].label} −${fmt(l.missing, l.k === 'k' || l.k === 'produce' || l.missing >= 10 ? 0 : 1)} ${LACKS[l.k].unit}` }));
	let title: string;
	let note: string | null = null;
	let stat: AdviceStat | null = null;
	if (goal === 'sweet') {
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
	return { goal, title, note, left, lacks: lackChips, stat, items };
}

/** taken from the advice: offered more */
export function adviceTaken(db: Db, ref: string) {
	db.insert(foodAdvice)
		.values({ ref, taken: 1 })
		.onConflictDoUpdate({ target: foodAdvice.ref, set: { taken: sqlPlus(foodAdvice.taken), restUntil: null } })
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
