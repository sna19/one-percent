import { describe, expect, it } from 'vitest';
import { amountText, bmrOf, DEFAULT_PROFILE, limitState, mealOf, per100Of, ruPortion, saltG, scale, sum, tagsOf, targetsOf, tdeeFromData, trendOf, weeklyRate, empty, daySummary, NUTRIENTS, type Entry, type NutrientKey, type Nutrients } from './food.js';
import { withFood } from './nav.svelte.js';
import { addDays } from './dates.js';

describe('food', () => {
	it('scales a food to its grams and sums a day, unknown stays unknown', () => {
		const egg = { ...empty(), kcal: 143, p: 12.56, na: 142 };
		expect(scale(egg, 50)).toMatchObject({ kcal: 71.5, p: 6.28, na: 71, f: null });
		expect(sum([scale(egg, 50), { ...empty(), kcal: 100, f: 3 }])).toMatchObject({ kcal: 171.5, p: 6.28, f: 3 });
		expect(saltG(2000)).toBeCloseTo(5.08, 2);
	});
	it('Mifflin–St Jeor and the targets: the pace as a deficit, never under the floor', () => {
		const p = { ...DEFAULT_PROFILE, sex: 'm' as const, birthYear: 1980, heightCm: 180, activity: 1.375, goalKg: 85 };
		// 10·110 + 6.25·180 − 5·46 + 5
		expect(bmrOf(p, 110, 2026)).toBe(1100 + 1125 - 230 + 5);
		const t = targetsOf(p, 110, 2026);
		expect(t.tdee).toBe(Math.round(2000 * 1.375));
		expect(t.kcal).toBe(Math.round((2750 - 550) / 10) * 10);
		expect(t.p).toBe(Math.round(85 * 1.5));
		expect(t.na).toBe(2000);
		expect(targetsOf({ ...p, paceKg: 1, activity: 1.2 }, 70, 2026).floored).toBe(true);
		expect(targetsOf({ ...p, kcalOverride: 1900 }, 110, 2026)).toMatchObject({ kcal: 1900, source: 'own' });
		expect(targetsOf(DEFAULT_PROFILE, 100, 2026)).toMatchObject({ kcal: null, source: 'none' });
	});
	it('the weight trend smooths the days and gives a weekly rate', () => {
		const days = Array.from({ length: 21 }, (_, i) => ({ date: addDays('2026-11-01', i), kg: 110 - i * 0.1 + (i % 2 ? 0.6 : -0.6) }));
		const t = trendOf(days);
		expect(t[0].trend).toBe(days[0].kg);
		// the day's swing of ±0.6 kg barely moves the trend
		expect(Math.abs(t[10].trend - t[9].trend)).toBeLessThan(0.2);
		expect(weeklyRate(t, '2026-11-21')).toBeLessThan(0);
	});
	it('the spend from the owner\'s data: only with two weeks of weighings and food on most days', () => {
		const pts = trendOf(Array.from({ length: 22 }, (_, i) => ({ date: addDays('2026-11-01', i), kg: 100 - i * (0.5 / 7) })));
		const food = Array.from({ length: 22 }, (_, i) => ({ date: addDays('2026-11-01', i), kcal: 2000 }));
		const x = tdeeFromData(food, pts, '2026-11-23')!;
		expect(x.days).toBeGreaterThanOrEqual(14);
		expect(x.tdee).toBeGreaterThan(2000);
		expect(tdeeFromData(food.slice(0, 5), pts, '2026-11-23')).toBeNull();
	});
	it('a meal by the clock, USDA portions in Russian', () => {
		expect([mealOf(8), mealOf(13), mealOf(19), mealOf(23)]).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
		expect(ruPortion('1 cup, chopped')).toBe('1 стакан, chopped');
		expect(ruPortion('tbsp')).toBe('ст. ложка');
	});
	it('an entry\'s amount, its per-100 g back, the salt limit in words', () => {
		expect(amountText(150, '', 150)).toBe('150 г');
		expect(amountText(2, 'шт', 100)).toBe('2 шт · 100 г');
		expect(amountText(1, 'ломтик', 32)).toBe('ломтик · 32 г');
		expect(amountText(1.5, 'стакан', 252)).toBe('1,5 × стакан · 252 г');
		const e = { ...empty(), kcal: 155, na: 124, grams: 100 };
		expect(per100Of({ ...e, grams: 50 })).toMatchObject({ kcal: 310, na: 248 });
		expect(per100Of({ ...e, grams: null })).toBeNull();
		expect([limitState(1000, 2000), limitState(1600, 2000), limitState(2100, 2000), limitState(null, 2000)]).toEqual(['ok', 'near', 'over', 'ok']);
	});
	it('«Питание» joins a bar set before it, after the skills and deeds; a full bar gives up the goals', () => {
		expect(withFood(['today', 'deeds', 'week', 'goals', 'pressure'])).toEqual(['today', 'deeds', 'food', 'week', 'pressure']);
		expect(withFood(['today', 'week'])).toEqual(['today', 'food', 'week']);
		expect(withFood(['week', 'links', 'inbox', 'settings', 'pressure'])).toEqual(['food', 'week', 'links', 'inbox', 'settings']);
		expect(withFood(['food', 'today'])).toEqual(['food', 'today']);
	});
});

describe('marks of a food', () => {
	const n = (x: Partial<ReturnType<typeof empty>>) => ({ ...empty(), ...x });
	it('red over the Israeli red-label limits, stricter for drinks; the sugar of fruit is not a warning', () => {
		expect(tagsOf(n({ kcal: 250, na: 401 }))).toEqual(['salty']);
		expect(tagsOf(n({ kcal: 250, na: 400 }))).toEqual([]);
		expect(tagsOf(n({ kcal: 40, sug: 6 }), 'drink')).toEqual(['sweet']);
		expect(tagsOf(n({ kcal: 40, sug: 6 }))).toEqual([]);
		expect(tagsOf(n({ kcal: 280, sug: 63 }), 'produce')).toEqual([]);
		expect(tagsOf(n({ kcal: 884, f: 100, sat: 14 }))).toEqual(['fatty']);
	});
	it('green when rich: protein by its share of energy, fibre per 100 g or per 100 kcal, minerals also per 100 kcal', () => {
		expect(tagsOf(n({ kcal: 98, p: 11 }))).toEqual(['protein']);
		expect(tagsOf(n({ kcal: 23, p: 2.9 }))).toEqual([]);
		expect(tagsOf(n({ kcal: 19, fib: 1.1 }))).toEqual(['fiber']);
		expect(tagsOf(n({ kcal: 89, k: 358 }))).toEqual(['k']);
		// milk chocolate: magnesium per 100 g, but with 535 kcal — not «rich»
		expect(tagsOf(n({ kcal: 535, sug: 52, sat: 18, mg: 63 }))).toEqual(['sweet', 'fatty']);
	});
});

describe('daySummary', () => {
	const ent = (ref: string, name: string, n: Partial<Nutrients>): Entry => ({ ...empty(), id: 0, date: '2026-12-10', meal: 'lunch', ref, name, amount: 1, portion: '', grams: null, ...n, kcal: n.kcal ?? 100 });
	const daily = (k: NutrientKey) => NUTRIENTS.find((n) => n.key === k)!.daily ?? (k === 'p' ? 100 : null);
	it('gathers a food eaten twice, ranks by the norms covered, names the leaders and the salt', () => {
		const s = daySummary(
			[
				ent('a:curd', 'Творог', { p: 18, ca: 150, na: 40 }),
				ent('a:curd', 'Творог', { p: 18, ca: 150, na: 40 }),
				ent('a:spinach', 'Шпинат', { k: 1000, mg: 160, fe: 4, vc: 50, fib: 4 }),
				ent('quick', 'Ресторан', { kcal: 600 }),
				ent('a:pickles', 'Огурцы солёные', { na: 1200, k: 50 })
			],
			daily
		);
		expect(s.heroes.map((h) => h.name)).toEqual(['Шпинат', 'Творог']);
		expect(s.heroes[0].best.map((b) => b.key)).toEqual(['vc', 'fe', 'mg']);
		const p = s.good.find((n) => n.key === 'p')!;
		expect(p).toMatchObject({ total: 36, pct: 36, top: [{ ref: 'a:curd', name: 'Творог', value: 36, share: 100 }] });
		const na = s.limits.find((n) => n.key === 'na')!;
		expect(na.limit).toBe(true);
		expect(na.top[0]).toMatchObject({ name: 'Огурцы солёные', share: 94 });
		expect(s.heroes.some((h) => h.ref === null)).toBe(false);
		expect(s.good.some((n) => n.key === 'vd')).toBe(false);
	});
});
