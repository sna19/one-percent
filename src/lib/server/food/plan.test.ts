import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { entriesOf } from './diary.js';
import { DISHES, WEEK_TEMPLATE } from './dishes.js';
import { ateOther, eatPlanned, planDay, resolvedDishes, swapOptions, undoMeal } from './plan.js';
import { writeSetting } from '../appSettings.js';

// 2026-03-10 is a Tuesday: an office day (template: З4, О2, П4, У3)
const TUE = '2026-03-10';
const MON = '2026-03-09';
const SAT = '2026-03-14';

/** the spec's «≈ккал» of each dish: the catalog's grams should land near them */
const SPEC_KCAL: Record<string, number> = {
	З1: 430, З2: 470, З3: 450, З4: 450, З5: 450, З6: 440,
	О1: 500, О2: 550, О3: 550, О4: 600, О5: 620,
	Д1: 580, Д2: 500, Д3: 560, Д4: 480,
	У1: 430, У2: 330, У3: 400, У4: 390, У5: 340, У6: 400, У7: 330,
	П1: 175, П2: 120, П3: 130, П4: 135, П5: 170, П6: 120, Н1: 285
};

describe('the program\'s dishes and day', () => {
	it('every dish is made of the catalog\'s foods, near the spec\'s calories', () => {
		const all = resolvedDishes();
		expect(all.size).toBe(DISHES.length);
		for (const [code, d] of all) {
			const kcal = d.n.kcal ?? 0;
			expect(Math.abs(kcal - SPEC_KCAL[code]) / SPEC_KCAL[code], `${code}: ${kcal} vs ${SPEC_KCAL[code]}`).toBeLessThan(0.25);
		}
		for (const day of Object.values(WEEK_TEMPLATE)) for (const code of Object.values(day)) if (code) expect(all.has(code), code).toBe(true);
	});

	it('the day: the template by the weekday; Saturday\'s lunch is the free meal', () => {
		const { db } = openDb(':memory:');
		const d = planDay(db, TUE);
		expect(d.type).toBe('office');
		expect(d.meals.map((m) => m.dish?.code)).toEqual(['З4', 'О2', 'П4', 'У3']);
		expect(d.meals.every((m) => m.status === 'planned')).toBe(true);
		expect(planDay(db, MON).type).toBe('home');
		const sat = planDay(db, SAT);
		expect(sat.type).toBe('weekend');
		expect(sat.meals[1].dish).toBeNull();
		expect(sat.planKcal).toBeGreaterThan(sat.freeKcal);
	});

	it('«Съел по плану»: one tap writes the dish to the journal; undo takes it back', () => {
		const { db } = openDb(':memory:');
		const ids = eatPlanned(db, TUE, 'breakfast');
		const entries = entriesOf(db, TUE);
		expect(entries.map((e) => e.id)).toEqual(ids);
		expect(entries.every((e) => e.meal === 'breakfast')).toBe(true);
		expect(Math.abs(entries.reduce((n, e) => n + e.kcal, 0) - (resolvedDishes().get('З4')!.n.kcal ?? 0))).toBeLessThan(5);
		expect(planDay(db, TUE).meals[0].status).toBe('eaten');
		expect(() => eatPlanned(db, TUE, 'breakfast')).toThrow();
		undoMeal(db, TUE, 'breakfast');
		expect(entriesOf(db, TUE)).toEqual([]);
		expect(planDay(db, TUE).meals[0]).toMatchObject({ status: 'planned', fromCode: null });
	});

	it('«Заменить»: the same meal, the office\'s lunches on an office day, within the registry\'s share', () => {
		const { db } = openDb(':memory:');
		const opts = swapOptions(db, TUE, 'lunch');
		expect(opts.length).toBeGreaterThanOrEqual(2);
		expect(opts.length).toBeLessThanOrEqual(3);
		expect(opts.every((o) => o.dish.slot === 'lunch' && o.dish.place !== 'home' && o.dish.code !== 'О2')).toBe(true);
		expect(swapOptions(db, MON, 'lunch').every((o) => o.dish.place !== 'office')).toBe(true);
		writeSetting(db, 'food.swap_kcal', 5);
		expect(swapOptions(db, TUE, 'dinner').length).toBeGreaterThanOrEqual(2);
		const alt = opts[0].dish.code;
		eatPlanned(db, TUE, 'lunch', alt);
		expect(planDay(db, TUE).meals[1]).toMatchObject({ status: 'eaten', fromCode: 'О2', dish: { code: alt } });
		expect(() => eatPlanned(db, TUE, 'dinner', 'З1')).toThrow();
		expect(() => swapOptions(db, TUE, 'brunch')).toThrow();
	});

	it('«Съел другое»: the meal is marked swapped; the free meal cannot be eaten «по плану»', () => {
		const { db } = openDb(':memory:');
		ateOther(db, TUE, 'dinner');
		expect(planDay(db, TUE).meals[3].status).toBe('swapped');
		undoMeal(db, TUE, 'dinner');
		expect(planDay(db, TUE).meals[3].status).toBe('planned');
		expect(() => eatPlanned(db, SAT, 'lunch')).toThrow();
	});
});
