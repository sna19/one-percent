import { describe, expect, it } from 'vitest';
import { openDb } from './db.js';
import { addReading, deleteReading, pressureData, setDay, updateReading } from './pressure.js';

describe('pressure records', () => {
	it('keeps readings, edits and removes them; refuses typos', () => {
		const { db } = openDb(':memory:');
		const id = addReading(db, { date: '2026-12-07', slot: 'morning', time: '07:40', sys: 128, dia: 84, pulse: 70 });
		addReading(db, { date: '2026-12-06', slot: 'evening', time: '21:05', sys: 131, dia: 86, pulse: '' });
		expect(pressureData(db).readings.map((r) => [r.date, r.sys, r.dia, r.pulse])).toEqual([
			['2026-12-06', 131, 86, null],
			['2026-12-07', 128, 84, 70]
		]);
		updateReading(db, id, { date: '2026-12-07', slot: 'morning', time: '07:40', sys: 124, dia: 82, pulse: 68, note: ' после кофе ' });
		expect(pressureData(db).readings[1]).toMatchObject({ sys: 124, note: 'после кофе' });
		expect(() => addReading(db, { date: '2026-12-07', slot: 'morning', time: '07:40', sys: 84, dia: 128 })).toThrow(/больше нижнего/);
		expect(() => addReading(db, { date: '2026-13-07', slot: 'morning', time: '07:40', sys: 120, dia: 80 })).toThrow(/дата/);
		deleteReading(db, id);
		expect(pressureData(db).readings).toHaveLength(1);
	});
	it('a day changes field by field and goes when empty', () => {
		const { db } = openDb(':memory:');
		setDay(db, '2026-12-07', { coffee: 2 });
		setDay(db, '2026-12-07', { stress: 1, sleep: 6.5 });
		expect(pressureData(db).days).toEqual([{ date: '2026-12-07', coffee: 2, stress: 1, sleep: 6.5, note: null }]);
		expect(() => setDay(db, '2026-12-07', { sleep: 6.3 })).toThrow(/Сон/);
		setDay(db, '2026-12-07', { coffee: null, stress: null, sleep: null });
		expect(pressureData(db).days).toEqual([]);
	});
});
