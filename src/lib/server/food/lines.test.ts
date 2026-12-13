import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { saveHealth } from '../program.js';
import { addEntry, entriesOf, foodOf, saveCustom, searchFoods, setFavorite } from './diary.js';
import { foodTagsView, setFoodTag } from './lines.js';
import { shopPlan } from './shop.js';
import { addDays } from '../../dates.js';

const T = '2026-03-10';
const find = (db: ReturnType<typeof openDb>['db'], q: string) => searchFoods(db, q).find((f) => f.source === 'everyday')!;

describe('red lines on foods', () => {
	it('a food shows its lines; groups A and B wait for the profile', () => {
		const { db } = openDb(':memory:');
		expect(find(db, 'колбаса').lines).toContain('processed_meat');
		const g = find(db, 'грейпфрут');
		expect(g.lines).toEqual([]);
		saveHealth(db, { milestones: [], medFlags: ['grapefruit'], conditionFlags: [], nextLabDate: null });
		expect(foodOf(db, g.ref)!.lines).toEqual(['grapefruit']);
	});

	it('the hand: a tag on, a tag off, back to the name forgets the hand', () => {
		const { db } = openDb(':memory:');
		const apple = find(db, 'яблоко');
		expect(apple.lines).toEqual([]);
		expect(setFoodTag(db, apple.ref, 'sauce', true).lines).toEqual(['sauce']);
		expect(foodOf(db, apple.ref)!.lines).toEqual(['sauce']);
		setFoodTag(db, apple.ref, 'sauce', false);
		expect(foodTagsView(db, apple.ref).tags).toEqual(foodTagsView(db, apple.ref).auto);
		const sausage = find(db, 'колбаса');
		setFoodTag(db, sausage.ref, 'processed_meat', false);
		expect(foodOf(db, sausage.ref)!.lines).not.toContain('processed_meat');
		expect(() => setFoodTag(db, 'nope:1', 'sauce', true)).toThrow();
		expect(() => setFoodTag(db, apple.ref, 'nonsense', true)).toThrow();
		expect(() => setFoodTag(db, 'custom:999', 'sauce', true)).toThrow();
	});

	it('the journal: an entry carries its lines; a custom food is tagged by its name', () => {
		const { db } = openDb(':memory:');
		const id = saveCustom(db, { name: 'Чипсы домашние', unit: 'g', kcal: 500, portions: [] });
		addEntry(db, { date: T, meal: 'snack', ref: `custom:${id}`, amount: 30, portion: '' });
		addEntry(db, { date: T, meal: 'snack', ref: find(db, 'яблоко').ref, amount: 1, portion: 'шт' });
		const [chips, apple] = entriesOf(db, T);
		expect(chips.lines).toEqual(['salty_snack']);
		expect(apple.lines).toEqual([]);
	});

	it('the shopping list: a food of group C goes to «Заменить» with ⛔; starred — stays, with ⛔', () => {
		const { db } = openDb(':memory:');
		const sausage = find(db, 'колбаса');
		const pita = find(db, 'пита');
		for (const d of [0, 1, 2]) {
			addEntry(db, { date: addDays(T, -d), meal: 'lunch', ref: sausage.ref, amount: 50, portion: '' });
			addEntry(db, { date: addDays(T, -d), meal: 'lunch', ref: pita.ref, amount: 1, portion: '' });
		}
		let s = shopPlan(db, T);
		const rows = s.shelves.flatMap((x) => x.rows);
		expect(rows.some((r) => r.name === sausage.name)).toBe(false);
		expect(s.swaps.find((w) => w.name === sausage.name)?.lines).toContain('processed_meat');
		setFavorite(db, pita.ref, true);
		s = shopPlan(db, T);
		const kept = s.shelves.flatMap((x) => x.rows).find((r) => r.name === pita.name);
		expect(kept?.lines).toContain('refined_flour');
		// the list itself adds nothing of the lines A–C
		expect(s.shelves.flatMap((x) => x.rows).filter((r) => r.kind !== 'mine' && r.lines?.length)).toEqual([]);
	});
});
