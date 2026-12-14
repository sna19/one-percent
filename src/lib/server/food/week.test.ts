import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { writeSetting } from '../appSettings.js';
import { DISHES, WEEK_TEMPLATE } from './dishes.js';
import { eatPlanned, genDishes, planDay, regenWeek, setPlanned, weekView } from './plan.js';
import { candidates } from './week.js';

// 2026-03-08 is a Sunday: the week of 8–14 March; the next one starts on the 15th
const SUN = '2026-03-08';
const WED = '2026-03-11';
const NEXT = '2026-03-15';
const codes = (db: ReturnType<typeof openDb>['db'], date: string) => planDay(db, date).meals.map((m) => m.dish?.code ?? null);

describe('the generator of the week', () => {
	it('a meal takes only its dishes: the office\'s lunch on an office day, the shakshuka at the weekend, the night\'s never', () => {
		const all = genDishes();
		expect(candidates(all, 'office', 'lunch').every((d) => d.place !== 'home')).toBe(true);
		expect(candidates(all, 'home', 'lunch').every((d) => d.place !== 'office')).toBe(true);
		expect(candidates(all, 'office', 'breakfast').some((d) => d.code === 'З5')).toBe(false);
		expect(candidates(all, 'weekend', 'breakfast').some((d) => d.code === 'З5')).toBe(true);
		expect(candidates(all, 'home', 'breakfast').some((d) => d.place === 'office')).toBe(false);
		expect(candidates(all, 'weekend', 'snack').some((d) => d.code === 'Н1')).toBe(false);
	});

	it('the first week: the spec\'s template, changed only where a rule asks, and every rule met', () => {
		const { db } = openDb(':memory:');
		const w = weekView(db, SUN, SUN);
		expect(w.warnings).toEqual([]);
		let same = 0;
		for (const d of w.days) for (const m of d.meals) if (m.dish?.code === WEEK_TEMPLATE[new Date(`${d.date}T00:00:00Z`).getUTCDay()][m.slot]) same++;
		expect(same).toBeGreaterThanOrEqual(22);
		expect(w.days[6].meals[1].dish).toBeNull();
		expect(w.days.every((d) => d.meals.every((m) => m.status === 'planned'))).toBe(true);
	});

	it('the next week differs and keeps the rules; the same week asked again is the same', () => {
		const { db } = openDb(':memory:');
		weekView(db, SUN, SUN);
		const next = weekView(db, NEXT, SUN);
		expect(next.warnings).toEqual([]);
		const a = next.days.map((d) => d.meals.map((m) => m.dish?.code ?? null).join());
		const first = weekView(db, SUN, SUN).days.map((d) => d.meals.map((m) => m.dish?.code ?? null).join());
		expect(a).not.toEqual(first);
		expect(weekView(db, NEXT, SUN).days.map((d) => d.meals.map((m) => m.dish?.code ?? null).join())).toEqual(a);
	});

	it('«Пересобрать»: past days, eaten and pinned meals stay; the rest changes', () => {
		const { db } = openDb(':memory:');
		weekView(db, SUN, SUN);
		const mon = codes(db, '2026-03-09');
		eatPlanned(db, WED, 'breakfast');
		const eaten = codes(db, WED)[0];
		const thu = planDay(db, '2026-03-12');
		const pin = DISHES.find((d) => d.slot === 'dinner' && d.code !== thu.meals[3].dish!.code && d.place === 'any')!.code;
		setPlanned(db, '2026-03-12', 'dinner', pin);
		const before = weekView(db, SUN, WED).days.map((d) => d.meals.map((m) => m.dish?.code ?? null).join());
		regenWeek(db, SUN, WED);
		const after = weekView(db, SUN, WED);
		expect(codes(db, '2026-03-09')).toEqual(mon);
		expect(after.days[3].meals[0]).toMatchObject({ status: 'eaten', dish: { code: eaten } });
		expect(after.days[4].meals[3]).toMatchObject({ pinned: true, dish: { code: pin } });
		expect(after.days.map((d) => d.meals.map((m) => m.dish?.code ?? null).join())).not.toEqual(before);
	});

	it('a dish not of the meal is refused; unpin keeps the dish', () => {
		const { db } = openDb(':memory:');
		expect(() => setPlanned(db, SUN, 'lunch', 'Д1')).toThrow();
		expect(() => setPlanned(db, SUN, 'dinner', 'З1')).toThrow();
		setPlanned(db, SUN, 'lunch', 'О4');
		setPlanned(db, SUN, 'lunch', null);
		expect(planDay(db, SUN).meals[1]).toMatchObject({ pinned: false, dish: { code: 'О4' } });
	});

	it('a rule the week cannot meet is said in words, the plan stays', () => {
		const { db } = openDb(':memory:');
		writeSetting(db, 'food.week_fish', 7);
		writeSetting(db, 'food.week_repeat', 1);
		writeSetting(db, 'food.day_kcal_min', 2400);
		writeSetting(db, 'food.day_kcal_max', 2600);
		const w = weekView(db, SUN, SUN);
		expect(w.warnings.some((t) => t.startsWith('Рыба — ') || t.includes(' раза, не больше 1')), w.warnings.join(' / ')).toBe(true);
		expect(w.warnings.some((t) => t.startsWith('Вс: ≈')), w.warnings.join(' / ')).toBe(true);
		expect(w.days.every((d) => d.meals.length === 4)).toBe(true);
	});
});
