import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { addEntry, adviceFor, copyMeal, dayData, deleteEntry, quickAdd, recentFoods, saveCustom, saveProfile, searchFoods, setFavorite, setWeight, updateEntry } from './diary.js';
import { searchCatalog } from './catalog.js';
import { adviceSkipped, adviceTaken } from './advice.js';
import { shopPlan } from './shop.js';
import { addDays } from '../../dates.js';

describe('food diary', () => {
	it('finds everyday foods in Russian first, and USDA by English words', () => {
		expect(searchCatalog('яйцо')[0].name).toMatch(/^Яйцо/);
		expect(searchCatalog('хумус').map((f) => f.name)).toContain('Хумус');
		expect(searchCatalog('коттедж')[0].name).toMatch(/Творог/);
		expect(searchCatalog('chicken breast roasted').length).toBeGreaterThan(0);
		expect(searchCatalog('')).toEqual([]);
	});
	it('finds them by Hebrew too: without niqqud, geresh or final letters mattering; own foods named in Hebrew', () => {
		expect(searchCatalog('כוסמת')[0].name).toBe('Гречка варёная');
		expect(searchCatalog('קוטג')[0].name).toMatch(/Творог/);
		expect(searchCatalog("צ'יפס").map((f) => f.name)).toContain('Картофель фри');
		expect(searchCatalog('לחמ מלא')[0].name).toBe('Хлеб цельнозерновой');
		expect(searchCatalog('חוּמוּס')[0].name).toMatch(/Хумус/);
		const { db } = openDb(':memory:');
		expect(searchFoods(db, 'פיתה')[0]).toMatchObject({ name: 'Пита', sub: 'פיתה' });
		saveCustom(db, { name: 'חטיף אגוזים', kcal: 480 });
		expect(searchFoods(db, 'חטיף')[0]).toMatchObject({ name: 'חטיף אגוזים', source: 'custom' });
	});
	it('finds Israeli foods: the Ministry of Health database and the shops\' products, in Hebrew, with Hebrew portions', () => {
		const bamba = searchCatalog('במבה', 5);
		expect(bamba.every((f) => /במבה/.test(f.name))).toBe(true);
		expect(bamba.find((f) => f.source === 'moh')?.per100.kcal).toBeGreaterThan(400);
		const cottage = searchCatalog('קוטג 5 תנובה', 3).find((f) => f.source === 'moh')!;
		expect(cottage.name).toMatch(/קוטג' 5%/);
		expect(cottage.portions.map((p) => p.label)).toContain('גביע');
		expect(searchCatalog('שקשוקה').length).toBeGreaterThan(2);
		// the everyday food with a Russian name stays first when it matches
		expect(searchCatalog('חומוס')[0].source).toBe('everyday');
		const off = searchCatalog('', 1);
		expect(off).toEqual([]);
		const { db } = openDb(':memory:');
		const shop = searchFoods(db, 'עמק')
			.filter((f) => f.source === 'off')
			.at(0);
		expect(shop?.ref).toMatch(/^off:\d+/);
		expect(searchFoods(db, shop!.ref.slice(4))[0].ref).toBe(shop!.ref);
	});
	it('one tap: the salad, vegetables, a fruit, the dressing; vegetables and fruit of the day in grams', () => {
		const { db } = openDb(':memory:');
		const d0 = dayData(db, '2026-12-09', '2026-12-09');
		expect(d0.quick.map((q) => q.label)).toEqual(['Салат', 'Овощи', 'Фрукт', 'Масло', 'Соль']);
		const salad = d0.quick[0];
		// 300 g of cucumber, tomato, pepper and onion: few calories, some potassium and fibre
		expect(salad).toMatchObject({ ref: expect.stringMatching(/^mix:/), portion: 'тарелка', grams: 300 });
		expect(salad.kcal).toBeGreaterThan(40);
		expect(salad.kcal).toBeLessThan(80);
		addEntry(db, { date: '2026-12-09', meal: 'lunch', ref: salad.ref, amount: 1, portion: salad.portion });
		const oil = d0.quick.find((q) => q.label === 'Масло')!;
		expect(oil.kcal).toBeGreaterThan(100);
		addEntry(db, { date: '2026-12-09', meal: 'lunch', ref: oil.ref, amount: 1, portion: oil.portion });
		addEntry(db, { date: '2026-12-09', meal: 'lunch', ref: searchFoods(db, 'яблоко')[0].ref, amount: 1, portion: 'шт' });
		const d = dayData(db, '2026-12-09', '2026-12-09');
		expect(d.produceG).toBe(300 + 182);
		expect(d.totals.k).toBeGreaterThan(500);
		expect(d.totals.fib).toBeGreaterThan(4);
		expect(searchFoods(db, 'סלט ישראלי')[0].name).toBe('Салат израильский');
	});
	it('writes a food by its portion, keeps the nutrients of that amount, edits and removes', () => {
		const { db } = openDb(':memory:');
		const egg = searchFoods(db, 'яйцо варёное')[0];
		const id = addEntry(db, { date: '2026-12-09', meal: 'breakfast', ref: egg.ref, amount: 2, portion: 'шт' });
		let d = dayData(db, '2026-12-09', '2026-12-09');
		expect(d.entries[0]).toMatchObject({ name: 'Яйцо варёное', grams: 100, kcal: 155 });
		expect(d.totals.na).toBeGreaterThan(100);
		updateEntry(db, id, { amount: 3 });
		d = dayData(db, '2026-12-09', '2026-12-09');
		expect(d.entries[0]).toMatchObject({ amount: 3, grams: 150, kcal: 233 });
		updateEntry(db, id, { amount: 80, portion: '' });
		expect(dayData(db, '2026-12-09', '2026-12-09').entries[0]).toMatchObject({ grams: 80, kcal: 124 });
		expect(() => addEntry(db, { date: '2026-12-09', meal: 'brunch', ref: egg.ref, amount: 1 })).toThrow(/Приём/);
		expect(() => addEntry(db, { date: '2026-12-09', meal: 'lunch', ref: egg.ref, amount: 1, portion: 'вагон' })).toThrow(/порции/);
		deleteEntry(db, id);
		expect(dayData(db, '2026-12-09', '2026-12-09').entries).toEqual([]);
	});
	it('quick calories, a food of his own with salt from the label, «как вчера», the foods eaten before', () => {
		const { db } = openDb(':memory:');
		quickAdd(db, { date: '2026-12-08', meal: 'dinner', kcal: 650, name: 'Ресторан' });
		const cid = saveCustom(db, { name: 'Хлеб «Тестовый»', kcal: 240, p: 9, f: 2, c: 45, salt: 1.2, portions: [{ label: 'ломтик', grams: 30 }] });
		addEntry(db, { date: '2026-12-08', meal: 'dinner', ref: `custom:${cid}`, amount: 2, portion: 'ломтик' });
		let d = dayData(db, '2026-12-08', '2026-12-09');
		expect(d.totals.kcal).toBe(650 + 144);
		// the week strip: Sunday 6 … Saturday 12 December, calories where something is written
		expect(d.week.map((w) => w.date)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
		expect(d.week.map((w) => w.kcal)).toEqual([null, null, 650 + 144, null, null, null, null]);
		expect(d.entries[1].na).toBeCloseTo((1200 / 2.54) * 0.6, 0);
		expect(searchFoods(db, 'тестовый')[0].source).toBe('custom');
		expect(copyMeal(db, '2026-12-08', '2026-12-09', 'dinner')).toBe(2);
		d = dayData(db, '2026-12-09', '2026-12-09');
		expect(d.entries.map((e) => e.name)).toEqual(['Ресторан', 'Хлеб «Тестовый»']);
		expect(recentFoods(db, '2026-12-09')[0]).toMatchObject({ name: 'Хлеб «Тестовый»', times: 2, amount: 2, portion: 'ломтик' });
	});
	it('favourites: as eaten last, or the usual portion; the most eaten first; a quick entry is no food', () => {
		const { db } = openDb(':memory:');
		const bread = saveCustom(db, { name: 'Хлеб «Тестовый»', kcal: 240, p: 9, f: 2, c: 45, portions: [{ label: 'ломтик', grams: 30 }] });
		const curd = saveCustom(db, { name: 'Творог «Тестовый»', kcal: 100, p: 18, f: 2, c: 3 });
		const egg = saveCustom(db, { name: 'Яйцо «Тестовое»', kcal: 150, p: 13, f: 10, c: 1, portions: [{ label: 'шт', grams: 50 }] });
		addEntry(db, { date: '2026-12-08', meal: 'breakfast', ref: `custom:${curd}`, amount: 200, portion: '' });
		addEntry(db, { date: '2026-12-09', meal: 'breakfast', ref: `custom:${curd}`, amount: 150, portion: '' });
		setFavorite(db, `custom:${bread}`, true);
		setFavorite(db, `custom:${egg}`, true);
		setFavorite(db, `custom:${curd}`, true);
		setFavorite(db, `custom:${curd}`, true);
		const f = dayData(db, '2026-12-09', '2026-12-09').favorites;
		expect(f.map((r) => [r.name, r.times, r.amount, r.portion, r.kcal])).toEqual([
			['Творог «Тестовый»', 2, 150, '', 150],
			['Хлеб «Тестовый»', 0, 1, 'ломтик', 72],
			['Яйцо «Тестовое»', 0, 1, 'шт', 75]
		]);
		setFavorite(db, `custom:${bread}`, false);
		expect(dayData(db, '2026-12-09', '2026-12-09').favorites).toHaveLength(2);
		expect(() => setFavorite(db, 'quick', true)).toThrow();
		expect(() => setFavorite(db, 'custom:999', true)).toThrow();
	});
	it('targets come from the profile and the weight trend', () => {
		const { db } = openDb(':memory:');
		expect(dayData(db, '2026-12-09', '2026-12-09').body.targets.kcal).toBeNull();
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 180, activity: 1.375, goalKg: 85, paceKg: 0.5 });
		setWeight(db, '2026-12-09', 110);
		const b = dayData(db, '2026-12-09', '2026-12-09').body;
		expect(b.targets.kcal).toBe(2200);
		expect(b.dayKg).toBe(110);
		expect(() => setWeight(db, '2026-12-09', 5)).toThrow(/Вес/);
		expect(() => saveProfile(db, { heightCm: 20 })).toThrow();
	});
	it('«Что съесть»: ideas for what the day lacks, within the calories left; learns from «+» and «×»', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 180, activity: 1.375, goalKg: 85, paceKg: 0.5 });
		setWeight(db, '2026-12-09', 110);
		const add = (q: string, portion: string, amount = 1, meal = 'lunch') => addEntry(db, { date: '2026-12-09', meal, ref: searchFoods(db, q)[0].ref, amount, portion });
		add('хлеб белый', 'ломтик', 3, 'breakfast');
		add('рис варёный', 'стакан');
		add('шницель', 'шт');
		// only for today, and only when the hour is known
		expect(dayData(db, '2026-12-09', '2026-12-09').advice).toBeNull();
		expect(dayData(db, '2026-12-08', '2026-12-09', 19).advice).toBeNull();
		const a = dayData(db, '2026-12-09', '2026-12-09', 19).advice!;
		expect(a.title).toMatch(/^Осталось \d[\d\s]* ккал$/);
		expect(a.items).toHaveLength(3);
		expect(a.lacks.map((l) => l.goal)).toContain('fiber');
		const left = 2200 - dayData(db, '2026-12-09', '2026-12-09').totals.kcal!;
		for (const i of a.items) expect(i.kcal).toBeLessThan(left);
		// protein: the protein foods lead, each brings a real gain
		const p = adviceFor(db, '2026-12-09', '2026-12-09', 19, 'protein', 6);
		for (const i of p.items) expect(i.gains[0]).toMatchObject({ key: 'p' });
		expect(p.items[0].gains[0].value).toBeGreaterThanOrEqual(10);
		// sweet: only sweet things, lighter than a dessert
		const sw = adviceFor(db, '2026-12-09', '2026-12-09', 21, 'sweet', 8);
		expect(sw.items.length).toBeGreaterThan(2);
		for (const i of sw.items) expect(i.kcal).toBeLessThan(300);
		expect(sw.note).toMatch(/вод|чай/);
		// «×» puts an idea off; «+» brings it forward
		const first = adviceFor(db, '2026-12-09', '2026-12-09', 19, 'fiber', 10);
		adviceSkipped(db, first.items[0].ref, '2026-12-09');
		const after = adviceFor(db, '2026-12-09', '2026-12-09', 19, 'fiber', 10);
		expect(after.items.map((i) => i.ref)).not.toContain(first.items[0].ref);
		const low = after.items.at(-1)!;
		for (let n = 0; n < 6; n++) adviceTaken(db, low.ref, 'fiber');
		const taught = adviceFor(db, '2026-12-09', '2026-12-09', 19, 'fiber', 10).items.map((i) => i.ref);
		expect(taught.indexOf(low.ref)).toBeLessThan(after.items.length - 1);
		// the owner's own ideas are in the bank, in Russian and Hebrew
		expect(searchFoods(db, 'קולרבי')[0].name).toBe('Кольраби');
		expect(searchFoods(db, 'фенхель')[0].name).toBe('Фенхель');
	});
	it('the mentor\'s aims: pressure, vessels, sugar — the day against each, the ideas for it', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 180, activity: 1.375, goalKg: 85, paceKg: 0.5 });
		setWeight(db, '2026-12-09', 110);
		const add = (q: string, portion: string, amount = 1, date = '2026-12-09') => addEntry(db, { date, meal: 'lunch', ref: searchFoods(db, q)[0].ref, amount, portion });
		add('хлеб белый', 'ломтик', 3);
		add('сыр жёлтый', 'ломтик', 2);
		add('печенье', 'шт', 4);
		add('мандарин', 'шт', 2);
		// pressure: salt against its limit; no greens today — rocket, spinach, beetroot come first
		const bp = adviceFor(db, '2026-12-09', '2026-12-09', 13, 'bp', 8);
		expect(bp.checks.map((c) => c.label)).toEqual(['Соль', 'Калий', 'Магний', 'Зелень и свёкла']);
		expect(bp.checks[0]).toMatchObject({ limit: true, unit: 'г' });
		expect(bp.checks[3]).toMatchObject({ value: 0, state: 'low' });
		expect(bp.items.slice(0, 3).every((i) => i.gains.some((g) => g.text === 'нитраты'))).toBe(true);
		for (const i of bp.items) expect(i.tags).not.toContain('salty');
		// vessels: no fish this week — the oily fish come up; fish two days ago counts
		const v = adviceFor(db, '2026-12-09', '2026-12-09', 13, 'vessels', 6);
		expect(v.items.some((i) => i.gains.some((g) => g.text === 'омега-3'))).toBe(true);
		expect(v.checks.find((c) => c.label === 'Рыба')).toMatchObject({ value: 0, target: 2 });
		add('скумбрия', 'филе', 1, '2026-12-07');
		expect(adviceFor(db, '2026-12-09', '2026-12-09', 13, 'vessels', 6).checks.find((c) => c.label === 'Рыба')!.value).toBe(1);
		// each button picks for its own aim, not for what the day lacks: the leaders differ, and what was taken from one
		// button does not take over another
		const goals = ['bp', 'vessels', 'protein', 'k'] as const;
		const lead = (g: (typeof goals)[number]) => adviceFor(db, '2026-12-09', '2026-12-09', 13, g, 6).items.slice(0, 3).map((i) => i.ref);
		const before = goals.map(lead);
		expect(new Set(before.map((l) => l[0])).size).toBe(goals.length);
		const fiberLead = adviceFor(db, '2026-12-09', '2026-12-09', 13, 'fiber', 6).items[0].ref;
		for (let n = 0; n < 4; n++) adviceTaken(db, fiberLead, 'fiber');
		expect(goals.map((g) => lead(g)[0])).toEqual(before.map((l) => l[0]));
		// sugar: the cookies' sugar counts, the tangerines' does not
		const sg = adviceFor(db, '2026-12-09', '2026-12-09', 8, 'sugar', 6);
		const free = sg.checks.find((c) => c.label === 'Сахар добавленный')!;
		const all = dayData(db, '2026-12-09', '2026-12-09').totals.sug!;
		expect(free.value).toBeGreaterThan(5);
		expect(free.value).toBeLessThan(all - 10);
		for (const i of sg.items) expect(i.tags).not.toContain('sweet');
		// Israeli foods from the Ministry's bank are ideas too, under a Russian name
		const pro = adviceFor(db, '2026-12-09', '2026-12-09', 13, 'protein', 20);
		expect(pro.items.map((i) => i.name)).toContain('Творог без соли');
	});
});


describe('the shopping list of his own food', () => {
	it('history by sections, the swaps out of the basket, what the weeks lacked, the doctor fills the rest', () => {
		const { db } = openDb(':memory:');
		const ref = (q: string) => searchCatalog(q)[0].ref;
		const today = '2026-12-11';
		const day = (n: number) => addDays(today, -n);
		// salmon twice, kefir three days, white bread four, cucumber once (not enough), a favourite never eaten
		for (const n of [1, 5]) addEntry(db, { date: day(n), meal: 'lunch', ref: ref('лосось'), amount: 1, portion: '' });
		for (const n of [1, 2, 3]) addEntry(db, { date: day(n), meal: 'breakfast', ref: ref('кефир'), amount: 1, portion: '' });
		for (const n of [1, 2, 3, 4]) addEntry(db, { date: day(n), meal: 'breakfast', ref: ref('пита'), amount: 1, portion: '' });
		addEntry(db, { date: day(2), meal: 'lunch', ref: ref('огурец'), amount: 1, portion: '' });
		setFavorite(db, ref('гречка'), true);
		const s = shopPlan(db, today);
		const rows = s.shelves.flatMap((x) => x.rows.map((r) => ({ ...r, section: x.key })));
		const mine = rows.filter((r) => r.kind === 'mine');
		expect(mine.find((r) => /Лосось/.test(r.name))).toMatchObject({ section: 'fish', why: 'ели 2 дн. из 28' });
		expect(mine.find((r) => /Кефир/.test(r.name))).toMatchObject({ section: 'dairy', days: 3 });
		expect(mine.find((r) => /Гречка/.test(r.name))).toMatchObject({ section: 'grain', star: true, why: 'избранное' });
		expect(mine.some((r) => /Огурец/.test(r.name))).toBe(false);
		// the pita is the doctor's swap, not the basket's
		expect(mine.some((r) => /Пита/.test(r.name))).toBe(false);
		expect(s.swaps[0]).toMatchObject({ name: 'Пита', days: 4 });
		expect(s.swaps[0].to).toMatch(/цельнозерновой/);
		// five days written: what was lacking, and foods to close it
		expect(s.logged).toBe(5);
		expect(s.gaps.map((g) => g.text).join(' · ')).toMatch(/калий/);
		expect(rows.some((r) => r.kind === 'need' && /калий/.test(r.why))).toBe(true);
		expect(rows.some((r) => r.kind === 'need' && /зелень/.test(r.why))).toBe(true);
		// the doctor's list fills the rest: the lemons are there; the sections keep the supermarket's order
		expect(rows.some((r) => r.kind === 'base' && r.name === 'Лимоны')).toBe(true);
		const order = s.shelves.map((x) => x.key);
		expect(order.indexOf('veg')).toBeLessThan(order.indexOf('dairy'));
		// nothing written: the doctor's list and the program's plan, no gaps
		const empty = shopPlan(openDb(':memory:').db, today);
		expect(empty.gaps).toEqual([]);
		expect(empty.shelves.flatMap((x) => x.rows).every((r) => r.kind === 'base' || r.kind === 'plan')).toBe(true);
	});
});
