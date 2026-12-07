import { describe, expect, it } from 'vitest';
import { avg, effects, over, periodFrom, readingError, sittings, slotOf, summary, type BpDay, type Reading } from './pressure.js';

let id = 0;
const r = (date: string, time: string, sys: number, dia: number, pulse: number | null = null): Reading => ({ id: ++id, date, slot: slotOf(time), time, sys, dia, pulse, note: null });
const day = (date: string, x: Partial<BpDay>): BpDay => ({ date, coffee: null, stress: null, sleep: null, note: null, ...x });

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
	it('compares days with a thing and without, only with two days on each side', () => {
		const s = sittings([r('2026-12-01', '07:00', 140, 90), r('2026-12-02', '07:00', 136, 88), r('2026-12-03', '07:00', 120, 80), r('2026-12-04', '07:00', 118, 76)]);
		const d = [day('2026-12-01', { stress: 2, coffee: 1 }), day('2026-12-02', { stress: 1 }), day('2026-12-03', { stress: 0 }), day('2026-12-04', { stress: 0, coffee: 3 })];
		const e = effects(s, d, '2026-12-01', '2026-12-07');
		expect(e.map((x) => [x.key, x.with.sys, x.with.dia, x.without.sys, x.without.dia])).toEqual([['stress', 138, 89, 119, 78]]);
	});
	it('shows how far over the aim', () => {
		expect(over({ sys: 128, dia: 84 })).toBe('+8/+4');
		expect(over({ sys: 125, dia: 78 })).toBe('+5/−2');
		expect(over({ sys: 120, dia: 80 })).toBeNull();
	});
});
