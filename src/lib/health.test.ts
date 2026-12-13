import { describe, expect, it } from 'vitest';
import { empty } from './food.js';
import { latestLabs, milestoneState, normRows, parseMilestones, type Norms } from './health.js';

const norms: Norms = { bmr: null, tdee: null, kcal: 2000, p: 140, f: null, c: null, fib: 35, na: 1500, k: 3500, source: 'own', floored: false, naMax: 2300, sat: 15, sug: 50 };
const fact = (x: Partial<Record<string, number>>) => ({ ...empty(), ...x });
const row = (rows: ReturnType<typeof normRows>, key: string) => rows.find((r) => r.key === key)!;

describe('parseMilestones', () => {
	it('reads numbers with commas, spaces and decimal commas', () => {
		expect(parseMilestones('80, 75; 70,5 и 65')).toEqual([80, 75, 70.5, 65]);
		expect(parseMilestones('80 80')).toEqual([80]);
	});
	it('rejects what cannot be a weight', () => {
		expect(parseMilestones('8, 75')).toBeNull();
	});
});

describe('milestoneState', () => {
	it('marks the passed ones and finds the next below the trend; the goal is a milestone too', () => {
		const s = milestoneState([80, 75], 77.4, 70);
		expect(s.all).toEqual([
			{ kg: 80, passed: true },
			{ kg: 75, passed: false },
			{ kg: 70, passed: false }
		]);
		expect(s.next).toBe(75);
		expect(s.left).toBe(2.4);
	});
	it('without a trend nothing is passed', () => {
		expect(milestoneState([80], null, null)).toEqual({ all: [{ kg: 80, passed: false }], next: 80, left: null });
	});
});

describe('latestLabs', () => {
	it('keeps the last value of each code with the one before, in the catalog order', () => {
		const out = latestLabs([
			{ id: 1, date: '2026-01-10', code: 'tg', value: 150, unit: 'мг/дл' },
			{ id: 2, date: '2026-06-10', code: 'tg', value: 180, unit: 'мг/дл' },
			{ id: 3, date: '2026-06-10', code: 'ldl', value: 120, unit: 'мг/дл' }
		]);
		expect(out.map((l) => l.code)).toEqual(['ldl', 'tg']);
		expect(out[1]).toMatchObject({ value: 180, prev: { date: '2026-01-10', value: 150 } });
		expect(out[0].prev).toBeNull();
	});
});

describe('normRows', () => {
	it('a target is short until reached, then fine', () => {
		expect(row(normRows(fact({ p: 100 }), norms), 'p')).toMatchObject({ state: 'short', note: 'ещё 40 г' });
		expect(row(normRows(fact({ p: 150 }), norms), 'p').state).toBe('ok');
	});
	it('sodium: near between the target and the upper limit, over past the limit', () => {
		expect(row(normRows(fact({ na: 900 }), norms), 'na').state).toBe('ok');
		expect(row(normRows(fact({ na: 1800 }), norms), 'na')).toMatchObject({ state: 'near', max: 2300 });
		expect(row(normRows(fact({ na: 2500 }), norms), 'na')).toMatchObject({ state: 'over', note: 'на 200 мг выше предела' });
	});
	it('calories: what is left, near from 90%, over past the norm', () => {
		expect(row(normRows(fact({ kcal: 1200 }), norms), 'kcal')).toMatchObject({ state: 'ok', note: 'осталось 800 ккал' });
		expect(row(normRows(fact({ kcal: 1850 }), norms), 'kcal').state).toBe('near');
		expect(row(normRows(fact({ kcal: 2100 }), norms), 'kcal').state).toBe('over');
	});
	it('no norm — no judgement', () => {
		expect(row(normRows(fact({}), { ...norms, kcal: null }), 'kcal')).toMatchObject({ state: null, norm: null });
	});
});
