import { describe, expect, it } from 'vitest';
import { openDb } from './db.js';
import { addLab, deleteLab, programDay, saveHealth } from './program.js';
import { addEntry, saveProfile, searchFoods, setWeight } from './food/diary.js';
import { writeSetting } from './appSettings.js';
import { addDays } from '../dates.js';

// an invented profile: no person's numbers in tests (Spec 014, «Приватность»)
const T = '2026-03-10';

describe('program', () => {
	it('an empty program: norms from «Питание» and the registry, nothing judged without data', () => {
		const { db } = openDb(':memory:');
		const d = programDay(db, T);
		expect(d.logged).toBe(false);
		expect(d.norms).toMatchObject({ fib: 35, k: 3500, naMax: 2300, sat: 15, sug: 50, na: 2000 });
		expect(d.rows.find((r) => r.key === 'kcal')).toMatchObject({ norm: null, state: null });
		expect(d.health).toEqual({ milestones: [], medFlags: [], conditionFlags: [], nextLabDate: null });
		expect(d.labs).toEqual([]);
	});

	it('the day: the journal against the norms; the registry changes them', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 175, goalKg: 70, kcalOverride: 1900, sodiumMg: 1500 });
		addEntry(db, { date: T, meal: 'lunch', ref: searchFoods(db, 'яблоко')[0].ref, amount: 1, portion: 'шт' });
		writeSetting(db, 'food.fiber', 30);
		const d = programDay(db, T);
		expect(d.logged).toBe(true);
		const kcal = d.rows.find((r) => r.key === 'kcal')!;
		expect(kcal.norm).toBe(1900);
		expect(kcal.fact).toBeGreaterThan(0);
		expect(d.rows.find((r) => r.key === 'fib')).toMatchObject({ norm: 30, state: 'short' });
		expect(d.rows.find((r) => r.key === 'na')).toMatchObject({ norm: 1500, max: 2300 });
	});

	it('the weight against the milestones; the goal from «Вес и цели» is one of them', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { goalKg: 70 });
		for (let i = 0; i < 10; i++) setWeight(db, addDays(T, -i), 79);
		saveHealth(db, { milestones: [80, 75], medFlags: ['k_retaining', 'nope'], conditionFlags: ['uric'], nextLabDate: '2026-06-01' });
		const d = programDay(db, T);
		expect(d.health).toEqual({ milestones: [80, 75], medFlags: ['k_retaining'], conditionFlags: ['uric'], nextLabDate: '2026-06-01' });
		expect(d.weight.milestones.map((m) => [m.kg, m.passed])).toEqual([
			[80, true],
			[75, false],
			[70, false]
		]);
		expect(d.weight.next).toBe(75);
		expect(() => saveHealth(db, { milestones: [5] })).toThrow();
		expect(() => saveHealth(db, { nextLabDate: 'soon' })).toThrow();
	});

	it('lab values: written with the catalog unit, the last one shown with the one before, deleted', () => {
		const { db } = openDb(':memory:');
		addLab(db, { date: '2026-01-05', code: 'tg', value: '150' });
		const id = addLab(db, { date: '2026-03-05', code: 'tg', value: '172,5' });
		const d = programDay(db, T);
		expect(d.labs[0]).toMatchObject({ code: 'tg', value: 172.5, unit: 'мг/дл', prev: { value: 150 } });
		expect(() => addLab(db, { date: T, code: 'xyz', value: 1 })).toThrow();
		expect(() => addLab(db, { date: T, code: 'tg', value: 'abc' })).toThrow();
		deleteLab(db, id);
		expect(programDay(db, T).labs[0]).toMatchObject({ value: 150, prev: null });
	});
});
