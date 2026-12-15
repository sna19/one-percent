import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { writeSetting } from '../appSettings.js';
import { addEntry } from './diary.js';
import { amountOf, BOUGHT_AS, BUY } from './buy.js';
import { eatPlanned, resolvedDishes, setPlanned } from './plan.js';
import { planNeeds, shopPlan } from './shop.js';

// 2026-03-13 is a Friday — the big trip by default; Monday the 16th — the fresh one
const FRI = '2026-03-13';
const TUE = '2026-03-10';

describe('shopping from the plan', () => {
	it('every food of the dishes is bought as something on a shelf', () => {
		for (const d of resolvedDishes().values())
			for (const i of d.items) {
				expect(BOUGHT_AS[i.ref], `${d.seed.code}: ${i.name}`).toBeDefined();
				for (const [k] of BOUGHT_AS[i.ref]) expect(BUY[k], k).toBeDefined();
			}
	});

	it('amounts: packs, pieces in packs, cans, weight by 100 g', () => {
		expect(amountOf(BUY.gvina, 450).text).toBe('2 уп. по 250 г');
		expect(amountOf(BUY.eggs, 450).text).toBe('1 уп. по 12 шт · нужно 9');
		expect(amountOf(BUY.tuna, 120).text).toBe('1 банк.');
		expect(amountOf(BUY.milk, 1300).text).toBe('2 л');
		expect(amountOf(BUY.salmon, 360).text).toBe('400 г');
		expect(amountOf(BUY.stewVeg, 1430).text).toBe('1,5 кг');
	});

	it('the big trip buys for a week, the fresh food until the top-up; another day — until the next trip', () => {
		const { db } = openDb(':memory:');
		const fri = planNeeds(db, FRI);
		expect(fri.window).toEqual({ from: FRI, to: '2026-03-19', freshTo: '2026-03-15' });
		const key = (k: string) => fri.rows.find((r) => r.key === `p:${k}`);
		expect(key('oats')?.plan?.amount).toMatch(/уп\./);
		expect(key('eggs')?.plan?.dishes.length).toBeGreaterThan(0);
		expect(planNeeds(db, TUE).window).toEqual({ from: TUE, to: '2026-03-12', freshTo: '2026-03-12' });
		writeSetting(db, 'food.shop_day', '0');
		expect(planNeeds(db, FRI).window!.to).toBe('2026-03-14');
	});

	it('eaten meals leave the list, a swapped dish changes it at once', () => {
		const { db } = openDb(':memory:');
		const has = (k: string) => planNeeds(db, TUE).rows.some((r) => r.key === `p:${k}`);
		expect(has('edamame')).toBe(false);
		setPlanned(db, TUE, 'snack', 'П6');
		expect(has('edamame')).toBe(true);
		const before = planNeeds(db, TUE).rows.length;
		eatPlanned(db, TUE, 'breakfast');
		eatPlanned(db, TUE, 'lunch');
		expect(planNeeds(db, TUE).rows.length).toBeLessThan(before);
	});

	it('one row a food: the plan joins his own row and the doctor\'s list does not repeat it', () => {
		const { db } = openDb(':memory:');
		for (const date of ['2026-03-01', '2026-03-03']) addEntry(db, { date, meal: 'breakfast', ref: 'usda:171287', amount: 100, portion: '' });
		const s = shopPlan(db, FRI);
		const rows = s.shelves.flatMap((x) => x.rows);
		const egg = rows.filter((r) => r.key === 'm:usda:171287' || r.key === 'p:eggs' || r.name === 'Яйца');
		expect(egg).toHaveLength(1);
		expect(egg[0]).toMatchObject({ kind: 'mine', plan: { amount: expect.stringMatching(/шт/) } });
		expect(rows.filter((r) => r.kind === 'base' && /огурц/i.test(r.name))).toEqual([]);
		expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
		expect(s.planWindow).not.toBeNull();
	});
});
