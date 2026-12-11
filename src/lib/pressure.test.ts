import { describe, expect, it } from 'vitest';
import { avg, effects, rolling7, factorDays, over, periodFrom, readingError, sittings, slotOf, summary, thresholdLabel, valueLabel, type Factor, type Reading } from './pressure.js';

let id = 0;
const r = (date: string, time: string, sys: number, dia: number, pulse: number | null = null): Reading => ({ id: ++id, date, slot: slotOf(time), time, sys, dia, pulse, note: null, invalid: false });
const factor = (id: number, x: Partial<Factor>): Factor => ({ id, name: `f${id}`, kind: 'number', unit: '', min: 0, max: 10, step: 1, levels: null, direction: 'above', threshold: 1, lagDays: 0, onChart: true, sortOrder: id, archivedAt: null, source: null, ...x });

describe('pressure', () => {
	it('a reading before two is the morning one', () => {
		expect(slotOf('07:30')).toBe('morning');
		expect(slotOf('13:59')).toBe('morning');
		expect(slotOf('14:00')).toBe('evening');
	});
	it('says what is wrong with a reading', () => {
		expect(readingError({ sys: 128, dia: 84, pulse: 70 })).toBeNull();
		expect(readingError({ sys: 128, dia: 84 })).toBeNull();
		expect(readingError({ sys: 12, dia: 8 })).toMatch(/Верхнее/);
		expect(readingError({ sys: 80, dia: 90 })).toMatch(/больше нижнего/);
		expect(readingError({ sys: 128, dia: 84, pulse: 400 })).toMatch(/Пульс/);
	});
	it('averages the readings of one sitting, morning before evening', () => {
		const s = sittings([r('2026-12-02', '20:10', 130, 85), r('2026-12-02', '07:40', 126, 82, 70), r('2026-12-02', '07:42', 122, 80, 66), r('2026-12-01', '21:00', 120, 78)]);
		expect(s.map((x) => [x.date, x.slot, x.sys, x.dia, x.pulse, x.n, x.time])).toEqual([
			['2026-12-01', 'evening', 120, 78, null, 1, '21:00'],
			['2026-12-02', 'morning', 124, 81, 68, 2, '07:40'],
			['2026-12-02', 'evening', 130, 85, null, 1, '20:10']
		]);
		expect(avg([])).toBeNull();
	});
	it('periods count back from today; «с начала» from the first record', () => {
		expect(periodFrom('week', '2026-12-07', '2026-11-01')).toBe('2026-12-01');
		expect(periodFrom('all', '2026-12-07', '2026-11-01')).toBe('2026-11-01');
		expect(periodFrom('all', '2026-12-07', null)).toBe('2026-12-07');
	});
	it('sums up a period: averages by time of day, on target, full days', () => {
		const s = sittings([r('2026-12-05', '07:00', 118, 78), r('2026-12-05', '20:00', 130, 86), r('2026-12-06', '07:00', 122, 80), r('2026-12-07', '07:00', 120, 76)]);
		const x = summary(s, '2026-12-01', '2026-12-07');
		expect(x.morning).toMatchObject({ sys: 120, dia: 78, n: 3 });
		expect(x.evening).toMatchObject({ sys: 130, dia: 86, n: 1 });
		expect(x.inTarget).toBe(2);
		// 5th and 6th are past days; today is not over yet
		expect([x.fullDays, x.days]).toEqual([1, 2]);
	});
	it('compares days with a factor and without, only with two days on each side', () => {
		const s = sittings([r('2026-12-01', '07:00', 140, 90), r('2026-12-02', '07:00', 136, 88), r('2026-12-03', '07:00', 120, 80), r('2026-12-04', '07:00', 118, 76)]);
		const stress = factor(2, { kind: 'scale', levels: ['спокойно', 'немного', 'сильно'] });
		const coffee = factor(1, { threshold: 2 });
		const v = [
			{ date: '2026-12-01', factorId: 2, value: 2 },
			{ date: '2026-12-02', factorId: 2, value: 1 },
			{ date: '2026-12-03', factorId: 2, value: 0 },
			{ date: '2026-12-04', factorId: 2, value: 0 },
			{ date: '2026-12-01', factorId: 1, value: 1 },
			{ date: '2026-12-04', factorId: 1, value: 3 }
		];
		const e = effects(s, [stress, coffee], v, '2026-12-01', '2026-12-07');
		expect(e.map((x) => [x.factor.id, x.enough, x.with?.sys, x.with?.dia, x.without?.sys, x.without?.dia])).toEqual([
			[2, true, 138, 89, 119, 78],
			[1, false, 118, 76, 140, 90]
		]);
	});
	it('a factor acts its after-days; an unmarked day is a «no» only for yes/no', () => {
		const shift = factor(5, { kind: 'yesno', lagDays: 2 });
		const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
		const st = factorDays(shift, [{ date: '2026-12-02', factorId: 5, value: 1 }], dates);
		expect(dates.map((d) => st.get(d))).toEqual(['without', 'with', 'with', 'with', 'without']);
		const sleep = factor(3, { direction: 'below', threshold: 6, unit: 'ч', step: 0.5 });
		const sl = factorDays(sleep, [{ date: '2026-12-01', factorId: 3, value: 5.5 }, { date: '2026-12-03', factorId: 3, value: 7 }], dates);
		expect(dates.map((d) => sl.get(d))).toEqual(['with', undefined, 'without', undefined, undefined]);
		expect(thresholdLabel(sleep)).toBe('меньше 6 ч');
		expect(valueLabel(sleep, 6.5)).toBe('6,5 ч');
		expect(thresholdLabel(factor(2, { kind: 'scale', levels: ['спокойно', 'немного', 'сильно'] }))).toBe('«немного» и сильнее');
	});
	it('shows how far over the aim', () => {
		// the aim is below 130/80 (owner 11.12.2026): 128/84 is over by the lower number only
		expect(over({ sys: 128, dia: 84 })).toBe('−2/+4');
		expect(over({ sys: 135, dia: 78 })).toBe('+5/−2');
		expect(over({ sys: 125, dia: 78 })).toBeNull();
		expect(over({ sys: 120, dia: 80 })).toBe('−10/0');
	});
	it('leaves a reading not at rest out of the means, but keeps it grey', () => {
		const a = r('2026-12-03', '07:40', 150, 95, 90);
		const b = r('2026-12-03', '07:42', 126, 82, 70);
		const c = r('2026-12-03', '07:45', 122, 78, 66);
		a.invalid = true;
		const [s] = sittings([a, b, c]);
		expect([s.sys, s.dia, s.n, s.invalid]).toEqual([124, 80, 2, false]);
		expect([s.min, s.max]).toEqual([{ sys: 122, dia: 78 }, { sys: 126, dia: 82 }]);
		const bad = r('2026-12-03', '20:00', 160, 100);
		bad.invalid = true;
		const all = sittings([a, b, c, bad]);
		expect(all[1].invalid).toBe(true);
		expect(all[1].sys).toBe(160);
		expect(summary(all, '2026-12-03', '2026-12-03').sittings).toBe(1);
	});
	it('the mean of seven days: the day and the six before, from three sittings', () => {
		const late = r('2026-12-09', '20:00', 170, 100);
		late.invalid = true;
		const list = sittings([r('2026-12-01', '07:00', 130, 80), r('2026-12-02', '07:00', 120, 80), r('2026-12-04', '07:00', 140, 90), r('2026-12-08', '07:00', 120, 80), r('2026-12-09', '07:00', 110, 70), late]);
		const days = ['2026-12-02', '2026-12-04', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-16'];
		expect(rolling7(list, days).map((x) => [x.date, x.sys, x.dia, x.n])).toEqual([
			['2026-12-04', 130, 83, 3],
			['2026-12-08', 127, 83, 3],
			['2026-12-09', 123, 80, 3],
			['2026-12-10', 123, 80, 3]
		]);
	});
});
