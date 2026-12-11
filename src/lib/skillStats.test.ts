import { describe, expect, it } from 'vitest';
import { periodRange, skillStats, statusOf, type StatPractice } from './skillStats.js';

const A: StatPractice = { id: 1, title: 'Английский', goalId: 1, goalTitle: 'Язык', color: 'blue', unit: 'мин', minDose: 5, normDose: 15, createdOn: '2026-01-01' };
const TODAY = '2026-12-10'; // Thursday; the week began on Sunday 6.12

describe('11.12.2026 statistics of a tab of «Навыки»', () => {
	it('periods follow the concept: a month of days, a quarter of weeks, a year of months; and the period before', () => {
		const m = periodRange('month', TODAY);
		expect([m.from, m.prevFrom, m.prevTo, m.cells.length, m.trend.length]).toEqual(['2026-11-15', '2026-10-18', '2026-11-14', 28, 4]);
		expect(m.cells.at(-1)).toMatchObject({ key: '2026-12-12', future: true });
		const q = periodRange('quarter', TODAY);
		expect([q.from, q.cells.length, q.cells[0].label]).toEqual(['2026-09-13', 13, '13.09']);
		const y = periodRange('year', TODAY);
		expect([y.from, y.prevFrom, y.prevTo, y.cells.length, y.cells.at(-1)!.label, y.cells.at(-1)!.to]).toEqual(['2026-01-01', '2025-01-01', '2025-12-31', 12, 'дек', '2026-12-31']);
	});
	it('counts the plan up to today (today only once done), the extra, the way back after a miss, and the trend', () => {
		const planned = new Set(['2026-10-19', '2026-10-21', '2026-11-16', '2026-11-18', '2026-11-20', '2026-12-08', '2026-12-09', '2026-12-10'].map((d) => `1|${d}`));
		const amount = new Map([
			['1|2026-10-19', 15],
			['1|2026-10-21', 20],
			['1|2026-11-16', 15],
			['1|2026-11-20', 5],
			['1|2026-11-22', 20]
		]);
		const s = skillStats({ practices: [A], planned, amount, lastDone: new Map([[1, '2026-11-22']]), totalReps: new Map([[1, 13]]) }, 'month', TODAY);
		const k = s.skills[0];
		expect(k.now).toEqual({ planned: 5, done: 2, bonus: 1, reps: 3, share: 0.4 });
		expect(k.prev.share).toBe(1);
		expect(k.delta).toBeCloseTo(-0.6);
		expect(k.recovery).toEqual({ misses: 3, back: 1, twice: 1 });
		expect(k.status).toBe('fading');
		expect(k.volume).toBe(40);
		expect(k.daysWithout).toBe(17);
		expect(k.weekdays[3]).toMatchObject({ planned: 2, done: 0, share: 0, weak: false });
		expect(k.trend.map((t) => [t.planned, t.done, t.smooth === null ? null : Math.round(t.smooth * 100)])).toEqual([
			[3, 2, 67],
			[0, 0, 67],
			[0, 0, 67],
			[2, 0, 40]
		]);
		const cell = (d: string) => k.cells.find((c) => c.key === d)!;
		expect([cell('2026-11-16').value, cell('2026-11-20').value, cell('2026-11-22').bonus, cell('2026-12-10').planned, cell('2026-12-11').future]).toEqual([1, 0.5, 1, 1, true]);
		expect(s.all.now).toEqual(k.now);
	});
	it('what the numbers say: a pause, the beginning, too heavy, holding, as usual', () => {
		const agg = (planned: number, done: number) => ({ planned, done, bonus: 0, reps: done, share: planned ? done / planned : null });
		expect(statusOf({ now: agg(0, 0), prev: agg(4, 4), delta: null, totalReps: 50 })).toBe('pause');
		expect(statusOf({ now: agg(4, 1), prev: agg(0, 0), delta: null, totalReps: 3 })).toBe('new');
		expect(statusOf({ now: agg(10, 4), prev: agg(10, 4), delta: 0, totalReps: 40 })).toBe('heavy');
		expect(statusOf({ now: agg(10, 9), prev: agg(10, 8), delta: 0.1, totalReps: 40 })).toBe('solid');
		expect(statusOf({ now: agg(10, 7), prev: agg(10, 7), delta: 0, totalReps: 40 })).toBe('ok');
	});
});
