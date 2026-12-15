import { and, gte, lte } from 'drizzle-orm';
import { addDays, type DateStr } from '../../dates.js';
import { NUTRIENTS, sum, type FoodView, type NutrientKey } from '../../food.js';
import { AIM_INFO, SHELVES, SHOP, type Shelf, type ShopGap, type ShopNeed, type ShopPlan, type ShopRow, type ShopSwap } from '../../food/mentor.js';
import type { Db } from '../db.js';
import { foodLog } from '../schema.js';
import { catalogFood } from './catalog.js';
import { FISH, ideaFoods, NITRATE } from './advice.js';
import { bodyOf, favoriteRefs, foodOf } from './diary.js';
import { flagsOf, linesReader } from './lines.js';
import { LINE, linesOf, tagsByName, type FoodTag } from '../../redlines.js';
import { settingStr } from '../appSettings.js';
import { amountOf, BOUGHT_AS, BUY } from './buy.js';
import { planDay } from './plan.js';

/**
 * «Купить», made of his own food (owner 11.12.2026: «из того, что я кушаю, собери мне более полезный и полный список
 * продуктов, раздели на разделы… в соответствии с картиной мира, историей и необходимостью»):
 * - history: what he ate on two days or more of the last 4 weeks, and his favourites — the base of the trip;
 * - the picture: a food the doctor's rules would swap («вместо → лучше») goes to «Заменить», not into the basket;
 * - need: what the last 2 weeks lacked on average (fibre, potassium, protein, calcium, magnesium, vitamin C; fish twice
 *   a week, legumes, greens) — the mentor's foods that close it;
 * - the doctor's list fills the rest. Everything by the supermarket's sections.
 */
export const SHOP_DAYS = 28;
const NEED_DAYS = 14;

const GROUP_SHELF: Record<string, Shelf> = {
	Овощи: 'veg',
	'Фрукты и ягоды': 'fruit',
	'Яйца и молочное': 'dairy',
	'Мясо и птица': 'meat',
	'Рыба и морепродукты': 'fish',
	Бобовые: 'legume',
	'Крупы, хлеб, макароны': 'grain',
	'Орехи и семена': 'nut',
	'Масла и соусы': 'taste',
	Напитки: 'drink',
	'Сладкое и снеки': 'sweet',
	'Готовые блюда': 'ready'
};
/** a food without an everyday group (the Ministry's, a shop's, USDA's, his own): its section by its name */
const BY_NAME: [RegExp, Shelf][] = [
	[FISH, 'fish'],
	[/молок|йогурт|кефир|сыр|творог|яйц|сметан|גבינ|חלב|יוגורט|ביצ|קוטג|לבנה|שמנת|טבורוג|milk|cheese|yogurt|egg/i, 'dairy'],
	[/кур|индей|говяд|мяс|фарш|котлет|шницел|עוף|הודו|בקר|שניצל|קציצ|chicken|turkey|beef|meat/i, 'meat'],
	[/нут|фасол|чечев|хумус|тофу|эдамаме|חומוס|עדשים|שעועית|טופו|אדממה|bean|lentil|chickpea|tofu/i, 'legume'],
	[/хлеб|пита|рис|макарон|паст|круп|овся|гречк|булгур|киноа|לחם|פיתה|אורז|פסטה|שיבולת|כוסמת|בורגול|קינואה|bread|rice|pasta|oat/i, 'grain'],
	[/орех|миндал|семечк|семен|тхин|кешью|אגוז|שקד|טחינ|גרעינ|קשיו|nut|almond|tahini|seed/i, 'nut'],
	[/масл|соус|кетчуп|майонез|специ|שמן|רוטב|קטשופ|מיונז|תבלין|oil|sauce/i, 'taste'],
	[/яблок|банан|апельс|мандарин|клементин|груш|виноград|ягод|клубник|малин|черник|киви|финик|תפוח|בננה|תפוז|קלמנטינ|ענב|תות|קיווי|תמר|אבטיח|apple|banana|orange|berr|grape|date/i, 'fruit'],
	[/шоколад|печень|конфет|вафл|торт|чипс|במבה|ביסלי|שוקולד|עוגי|ופל|חטיף|chocolate|cookie|chips/i, 'sweet']
];
export function shelfOf(f: Pick<FoodView, 'group' | 'kind' | 'name' | 'tags'>): Shelf {
	// potatoes lie with the vegetables in the shop, whatever the table calls them
	if (/картоф|батат|תפוח אדמה|תפוחי אדמה|בטטה|potato/i.test(f.name)) return 'veg';
	const g = f.group ? GROUP_SHELF[f.group] : undefined;
	if (g) return g;
	for (const [re, s] of BY_NAME) if (re.test(f.name)) return s;
	if (f.kind === 'drink') return 'drink';
	if (f.kind === 'produce') return 'veg';
	if (f.tags.includes('sweet')) return 'sweet';
	return 'other';
}

/** the doctor's swaps a food he eats would take: «вместо → лучше» */
const SWAP_OF: [RegExp, { aim: 'bp' | 'vessels' | 'sugar'; i: number }][] = [
	[/солён|солен|маринов|חמוצ|זית|олив/i, { aim: 'bp', i: 0 }],
	[/коттедж|קוטג/i, { aim: 'bp', i: 1 }],
	[/майонез|מיונז|ממרח/i, { aim: 'bp', i: 2 }],
	[/колбас|салями|сосиск|сардельк|ветчин|пастрам|נקניק|סלמי|פסטרמה/i, { aim: 'bp', i: 3 }],
	[/פיצוח|семечки жарен|солёные орех/i, { aim: 'bp', i: 4 }],
	[/соев|кубик|רוטב סויה/i, { aim: 'bp', i: 5 }],
	[/сливочное масло|חמאה|butter/i, { aim: 'vessels', i: 0 }],
	[/шницел|наггетс|полуфабрикат|שניצל|נאגטס/i, { aim: 'vessels', i: 1 }],
	[/жёлт|желт|твёрд|тверд|чеддер|гауда|эмек|моцарел|צהובה|עמק|גאודה|מוצרלה|צ׳דר/i, { aim: 'vessels', i: 2 }],
	[/печень|выпечк|круассан|бурекас|רוגלך|עוגי|מאפה|בורקס|קרואסון/i, { aim: 'vessels', i: 4 }],
	[/чипс|במבה|ביסלי|бамба|ציפס/i, { aim: 'vessels', i: 5 }],
	[/(^|\s)сок|מיץ|juice/i, { aim: 'sugar', i: 0 }],
	[/מעדן|пудинг|сладк\S* йогурт/i, { aim: 'sugar', i: 1 }],
	[/бел\S* хлеб|хлеб бел|пита|багет|лаваш|פיתה|לחם לבן|באגט|לאפה/i, { aim: 'sugar', i: 2 }],
	[/^рис|белый рис|паста|макарон|спагетти|אורז|פסטה|ספגטי/i, { aim: 'sugar', i: 3 }],
	[/суфган|סופגני|торт|עוגה/i, { aim: 'sugar', i: 4 }],
	[/кола|газировк|спрайт|קולה|ספרייט/i, { aim: 'sugar', i: 5 }]
];
const swapOf = (name: string) => {
	const m = SWAP_OF.find(([re]) => re.test(name));
	return m ? AIM_INFO[m[1].aim].swaps[m[1].i] : null;
};
/** a red mark without a doctor's swap: what to say instead */
const RED_TO: Record<string, { to: string; why: string }> = {
	salty: { to: 'версию без соли или реже', why: 'солёное: давление' },
	sweet: { to: 'фрукт, финики с орехом', why: 'сладкое: сахар' },
	fatty: { to: 'нежирную версию (5%, 9%)', why: 'насыщенные жиры: сосуды' }
};

const stem = (s: string) =>
	s
		.toLowerCase()
		.replace(/ё/g, 'е')
		.split(/[^\p{L}]+/u)
		.filter((w) => w.length >= 4)
		// «яйцо» and «яйца», «лимон» and «лимоны» are one
		.map((w) => w.slice(0, w.length <= 5 ? 3 : 4));

/** the first day after `from` that falls on the weekday */
const nextOn = (from: DateStr, wd: number) => {
	let d = addDays(from, 1);
	while (new Date(`${d}T00:00:00Z`).getUTCDay() !== wd) d = addDays(d, 1);
	return d;
};
const FRESH: Shelf[] = ['veg', 'fruit', 'fish'];

/**
 * Spec 015, step 5: what the program's plan needs until the next big trip — the planned meals' foods (a scenario's
 * dishes included, the eaten left out), summed by what is bought, rounded to packs or pieces. Fresh food only until the
 * fresh top-up. A food of the red lines A–C is never added by the plan. A swapped dish changes the list at once.
 */
export function planNeeds(db: Db, today: DateStr): { rows: ShopRow[]; refs: Map<string, string[]>; window: ShopPlan['planWindow'] } {
	const to = addDays(nextOn(today, Number(settingStr(db, 'food.shop_day'))), -1);
	const freshTo = [to, addDays(nextOn(today, Number(settingStr(db, 'food.fresh_day'))), -1)].sort()[0];
	const warn = linesReader(db);
	const need = new Map<string, { grams: number; dishes: Set<string> }>();
	const refs = new Map<string, string[]>();
	for (let d = today; d <= to; d = addDays(d, 1))
		for (const m of planDay(db, d, today).meals) {
			if (m.status !== 'planned' || !m.dish) continue;
			for (const i of m.dish.items) {
				if (warn(i.ref).some((t) => LINE[t]!.group !== 'D')) continue;
				for (const [key, per] of BOUGHT_AS[i.ref] ?? []) {
					if (d > freshTo && FRESH.includes(BUY[key].shelf)) continue;
					const x = need.get(key) ?? { grams: 0, dishes: new Set<string>() };
					x.grams += i.grams * per;
					x.dishes.add(m.dish.name);
					need.set(key, x);
					refs.set(i.ref, [...new Set([...(refs.get(i.ref) ?? []), key])]);
				}
			}
		}
	const rows: ShopRow[] = [...need].map(([key, x]) => {
		const b = BUY[key];
		const plan: ShopNeed = { amount: amountOf(b, x.grams).text, dishes: [...x.dishes], look: b.look ?? null };
		return { key: `p:${key}`, name: b.name, he: b.he, shelf: b.shelf, kind: 'plan', why: '', plan };
	});
	return { rows, refs, window: rows.length ? { from: today, to, freshTo } : null };
}

export function shopPlan(db: Db, today: DateStr): ShopPlan {
	const from = addDays(today, -(SHOP_DAYS - 1));
	const rows = db
		.select({ date: foodLog.date, ref: foodLog.ref, name: foodLog.name, kcal: foodLog.kcal, p: foodLog.p, f: foodLog.f, c: foodLog.c, fib: foodLog.fib, sug: foodLog.sug, sat: foodLog.sat, na: foodLog.na, k: foodLog.k, ca: foodLog.ca, fe: foodLog.fe, mg: foodLog.mg, vc: foodLog.vc, vd: foodLog.vd, b12: foodLog.b12, chol: foodLog.chol, alc: foodLog.alc })
		.from(foodLog)
		.where(and(gte(foodLog.date, from), lte(foodLog.date, today)))
		.all();
	const logged = new Set(rows.map((r) => r.date)).size;

	// ── history: his foods, by the days they were eaten ──
	const byRef = new Map<string, { name: string; days: Set<string> }>();
	for (const r of rows) {
		if (r.ref === 'quick') continue;
		const x = byRef.get(r.ref) ?? { name: r.name, days: new Set<string>() };
		x.days.add(r.date);
		byRef.set(r.ref, x);
	}
	const stars = new Set(favoriteRefs(db));
	// the red lines (Spec 014): A–C remind in the list; D is a limit, not a reason to buy less
	const lineReader = linesReader(db);
	const warn = (ref: string): FoodTag[] => lineReader(ref).filter((t) => LINE[t]!.group !== 'D');
	for (const ref of stars) if (!byRef.has(ref)) byRef.set(ref, { name: foodOf(db, ref)?.name ?? ref, days: new Set() });
	const out: ShopRow[] = [];
	const swaps: ShopSwap[] = [];
	for (const [ref, x] of byRef) {
		const star = stars.has(ref);
		if (x.days.size < 2 && !star) continue;
		const f = foodOf(db, ref);
		if (!f) continue;
		const sw = swapOf(f.name);
		const red = f.tags.find((t) => t === 'salty' || t === 'sweet' || t === 'fatty');
		const lines = warn(ref);
		// a starred food is his own choice: it stays in the basket, with ⛔ and the reason beside it
		if (!star && (sw || red || lines.length)) {
			const l = lines.length ? LINE[lines[0]]! : null;
			swaps.push({
				name: f.name,
				to: sw?.to ?? l?.instead ?? RED_TO[red!].to,
				why: sw?.why ?? (l ? l.title.toLowerCase() : RED_TO[red!].why),
				days: x.days.size,
				...(lines.length ? { lines } : {})
			});
			continue;
		}
		const he = catalogFood(ref)?.he ?? null;
		out.push({
			key: `m:${ref}`,
			name: f.name,
			he: he && he !== f.name ? he : null,
			shelf: shelfOf(f),
			kind: 'mine',
			why: x.days.size ? `ели ${x.days.size} дн. из ${SHOP_DAYS}` : 'избранное',
			star,
			days: x.days.size,
			...(lines.length ? { lines } : {})
		});
	}

	// ── need: what the last two weeks lacked, on the days written ──
	const gaps: ShopGap[] = [];
	const need: ShopRow[] = [];
	const recent = rows.filter((r) => r.date > addDays(today, -NEED_DAYS));
	const days = new Set(recent.map((r) => r.date)).size;
	if (days >= 3) {
		const t = bodyOf(db, today, today).targets;
		const tot = sum(recent);
		const daily = (k: NutrientKey) => NUTRIENTS.find((n) => n.key === k)!.daily;
		const norms: [NutrientKey, string, number][] = [
			['k', 'калий', t.k],
			['fib', 'клетчатка', t.fib],
			['p', 'белок', t.p ?? 60],
			['mg', 'магний', daily('mg')!],
			['ca', 'кальций', daily('ca')!],
			['vc', 'витамин C', daily('vc')!]
		];
		const ideas = ideaFoods((ref) => foodOf(db, ref, lineReader)).filter((c) => !c.tags.some((x) => x === 'salty' || x === 'sweet' || x === 'fatty') && !warn(c.ref).length);
		const have = new Set(out.map((r) => r.key.slice(2)));
		const take = (why: string, score: (c: (typeof ideas)[number]) => number, n = 1) => {
			for (const c of ideas
				.filter((c) => !have.has(c.ref) && score(c) > 0)
				.sort((a, b) => score(b) - score(a))
				.slice(0, n)) {
				have.add(c.ref);
				const f = foodOf(db, c.ref)!;
				const he = catalogFood(c.ref)?.he ?? null;
				need.push({ key: `n:${c.ref}`, name: c.name, he: he && he !== c.name ? he : null, shelf: shelfOf(f), kind: 'need', why });
			}
		};
		for (const [k, label, norm] of norms) {
			const pct = Math.round(((tot[k] ?? 0) / days / norm) * 100);
			if (pct >= 80) continue;
			gaps.push({ text: `${label} ${pct}%`, pct });
			// the deepest gaps get two foods, the others one: the list stays a trip, not a catalogue
			take(`не хватает: ${label} (${pct}% нормы)`, (c) => ((c.per100[k] ?? 0) * c.grams) / 100 / norm, pct < 50 ? 2 : 1);
		}
		const daysOf = (re: RegExp) => new Set(recent.filter((r) => re.test(r.name)).map((r) => r.date)).size;
		const fish = daysOf(FISH);
		if (fish < 4) {
			gaps.push({ text: `рыба ${fish} раз за 2 недели`, pct: Math.round((fish / 4) * 100) });
			take('рыба 2 раза в неделю: омега-3 для сосудов', (c) => (c.good.includes('omega3') && FISH.test(c.name) ? 1 : 0));
		}
		const isLegume = (ref: string) => {
			const f = ref === 'quick' ? null : foodOf(db, ref);
			return !!f && shelfOf(f) === 'legume';
		};
		const legume = new Set(recent.filter((r) => isLegume(r.ref)).map((r) => r.date)).size;
		if (legume < 4) {
			gaps.push({ text: `бобовые ${legume} дн. за 2 недели`, pct: Math.round((legume / 4) * 100) });
			take('бобовые чаще: клетчатка, белок, сахар ровнее', (c) => (c.good.includes('legume') ? ((c.per100.fib ?? 0) * c.grams) / 100 : 0));
		}
		const greens = daysOf(NITRATE);
		if (greens < 7) {
			gaps.push({ text: `зелень и свёкла ${greens} дн. за 2 недели`, pct: Math.round((greens / 7) * 100) });
			take('зелень и свёкла: нитраты для давления', (c) => (c.good.includes('nitrate') ? 1 : 0), 2);
		}
	}

	// ── the program's plan (Spec 015, step 5): its amount joins his own row of the same food, else a row of its own ──
	const planned = planNeeds(db, today);
	const merged = new Set<string>();
	for (const r of [...out, ...need]) {
		const ref = r.key.slice(2);
		const key = (planned.refs.get(ref) ?? []).find((k) => !merged.has(k));
		const p = key ? planned.rows.find((x) => x.key === `p:${key}`) : undefined;
		if (!key || !p) continue;
		r.plan = p.plan;
		merged.add(key);
	}
	const plan = planned.rows.filter((r) => !merged.has(r.key.slice(2)));

	// ── the picture: the doctor's list fills what history, need and the plan do not have ──
	const named = [...out, ...need, ...plan].flatMap((r) => stem(r.name));
	const flags = flagsOf(db);
	const base: ShopRow[] = SHOP.filter((s) => !s.avoid)
		.flatMap((s) => s.items)
		.filter((i) => !stem(i.name).some((w) => named.includes(w)))
		// the list itself never adds a food of the red lines (A–C)
		.filter((i) => !linesOf(tagsByName(`${i.name} ${i.he}`), flags).some((t) => LINE[t]!.group !== 'D'))
		.map((i) => ({ key: `b:${i.name}`, name: i.name, he: i.he, shelf: i.shelf ?? 'other', kind: 'base' as const, why: i.why ?? '' }));

	const order = { plan: 0, mine: 1, need: 2, base: 3 };
	const all = [...plan, ...out, ...need, ...base];
	return {
		window: SHOP_DAYS,
		logged,
		shelves: SHELVES.map((s) => ({
			key: s.key,
			title: s.title,
			he: s.he,
			rows: all
				.filter((r) => r.shelf === s.key)
				.sort((a, b) => Number(!!b.plan) - Number(!!a.plan) || order[a.kind] - order[b.kind] || Number(!!b.star) - Number(!!a.star) || (b.days ?? 0) - (a.days ?? 0))
		})).filter((s) => s.rows.length),
		swaps: swaps.sort((a, b) => b.days - a.days),
		gaps: gaps.sort((a, b) => a.pct - b.pct),
		planWindow: planned.window
	};
}

