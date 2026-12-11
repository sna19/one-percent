import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openDb } from './db.js';
import { addReading, archiveFactor, deleteEvent, deleteReading, orderFactors, pressureData, saveEvent, saveFactor, setDay, updateReading } from './pressure.js';
import { setWeight, weights } from './food/diary.js';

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
	it('starts with coffee, stress, sleep, a workout and salty food; a day keeps its words and values, null clears one', () => {
		const { db } = openDb(':memory:');
		expect(pressureData(db).factors.map((f) => [f.id, f.name, f.kind, f.lagDays])).toEqual([
			[1, 'Кофе', 'number', 0],
			[2, 'Волнение', 'scale', 0],
			[3, 'Сон', 'number', 0],
			[4, 'Тренировка', 'yesno', 0],
			[5, 'Солёная еда', 'yesno', 1],
			[6, 'Вес', 'number', 0]
		]);
		setDay(db, '2026-12-07', { values: { 1: 2 } });
		setDay(db, '2026-12-07', { note: ' тренировка ', values: { 2: 1, 3: 6.5 } });
		expect(pressureData(db).values.map((v) => [v.factorId, v.value])).toEqual([
			[1, 2],
			[2, 1],
			[3, 6.5]
		]);
		expect(pressureData(db).days).toEqual([{ date: '2026-12-07', note: 'тренировка' }]);
		expect(() => setDay(db, '2026-12-07', { values: { 3: 6.3 } })).toThrow(/шаг/);
		expect(() => setDay(db, '2026-12-07', { values: { 2: 5 } })).toThrow(/Волнение/);
		setDay(db, '2026-12-07', { note: '', values: { 1: null } });
		expect(pressureData(db).values).toHaveLength(2);
		expect(pressureData(db).days).toEqual([]);
	});
	it('factors are added, changed, ordered, deleted and brought back; a used one keeps its kind', () => {
		const { db } = openDb(':memory:');
		const id = saveFactor(db, { name: 'Ночная смена', kind: 'yesno', lagDays: 2, onChart: true });
		expect(pressureData(db).factors.at(-1)).toMatchObject({ id, kind: 'yesno', min: 0, max: 1, threshold: 1, lagDays: 2 });
		const lvl = saveFactor(db, { name: 'Соль', kind: 'scale', levels: ['мало', 'обычно', 'много'], threshold: 2 });
		expect(pressureData(db).factors.find((f) => f.id === lvl)).toMatchObject({ levels: ['мало', 'обычно', 'много'], max: 2 });
		expect(() => saveFactor(db, { name: 'X', kind: 'number', min: 5, max: 1, step: 1, threshold: 2 })).toThrow(/меньше/);
		setDay(db, '2026-12-07', { values: { [id]: 1 } });
		expect(() => saveFactor(db, { id, name: 'Ночная смена', kind: 'number', min: 0, max: 3, step: 1, threshold: 1 })).toThrow(/вид замера/);
		saveFactor(db, { id, name: 'Смена', kind: 'yesno', lagDays: 3, onChart: false });
		expect(pressureData(db).factors.find((f) => f.id === id)).toMatchObject({ name: 'Смена', lagDays: 3, onChart: false });
		orderFactors(db, [id, 1, 2, 3, lvl]);
		expect(pressureData(db).factors[0].id).toBe(id);
		archiveFactor(db, id, true);
		expect(pressureData(db).factors[0].archivedAt).toBeTruthy();
		expect(pressureData(db).values).toHaveLength(1);
		archiveFactor(db, id, false);
		expect(pressureData(db).factors[0].archivedAt).toBeNull();
	});
	it('a workout and salty food are added once: not beside a factor the owner already made', () => {
		const dir = mkdtempSync(join(tmpdir(), 'bp-'));
		const before = join(dir, 'before');
		cpSync(resolve('drizzle'), before, { recursive: true });
		const jp = join(before, 'meta', '_journal.json');
		const j = JSON.parse(readFileSync(jp, 'utf8'));
		j.entries = j.entries.filter((e: { tag: string }) => e.tag < '0019');
		writeFileSync(jp, JSON.stringify(j));
		const file = join(dir, 'db.sqlite');
		const first = openDb(file, before);
		first.sqlite.prepare("insert into bp_factors (name, kind, levels, threshold, sort_order) values ('Соль', 'scale', '[\"мало\",\"обычно\",\"много\"]', 2, 3)").run();
		first.sqlite.close();
		const { db, sqlite } = openDb(file, resolve('drizzle'));
		expect(pressureData(db).factors.map((f) => f.name)).toEqual(['Кофе', 'Волнение', 'Сон', 'Соль', 'Тренировка', 'Вес']);
		sqlite.close();
	});
	it('the migration carries coffee, stress and sleep of the days already written into the factors', () => {
		const dir = mkdtempSync(join(tmpdir(), 'bp-'));
		const all = resolve('drizzle');
		const before = join(dir, 'before');
		cpSync(all, before, { recursive: true });
		const jp = join(before, 'meta', '_journal.json');
		const j = JSON.parse(readFileSync(jp, 'utf8'));
		j.entries = j.entries.filter((e: { tag: string }) => e.tag < '0018');
		writeFileSync(jp, JSON.stringify(j));
		const file = join(dir, 'db.sqlite');
		openDb(file, before).sqlite.close();
		const raw = new Database(file);
		raw.prepare("insert into bp_days (date, coffee, stress, sleep, note) values ('2026-12-06', 3, 2, 5.5, 'смена'), ('2026-12-07', 1, null, null, null)").run();
		raw.close();
		const { db, sqlite } = openDb(file, all);
		const d = pressureData(db);
		expect(d.values.map((v) => [v.date, v.factorId, v.value])).toEqual([
			['2026-12-06', 1, 3],
			['2026-12-06', 2, 2],
			['2026-12-06', 3, 5.5],
			['2026-12-07', 1, 1]
		]);
		expect(d.days).toEqual([{ date: '2026-12-06', note: 'смена' }]);
		sqlite.close();
	});
	it('a reading not at rest is kept with its flag', () => {
		const { db } = openDb(':memory:');
		addReading(db, { date: '2026-12-10', slot: 'evening', time: '20:00', sys: 150, dia: 95, invalid: true });
		addReading(db, { date: '2026-12-10', slot: 'evening', time: '20:05', sys: 128, dia: 82, invalid: 'yes' });
		expect(pressureData(db).readings.map((r) => r.invalid)).toEqual([true, false]);
	});
	it('events: a day ahead too, a few words; changed and removed', () => {
		const { db } = openDb(':memory:');
		const id = saveEvent(db, { date: '2026-12-20', label: '  Смена дозы  ' });
		saveEvent(db, { date: '2026-12-01', label: 'Начал лекарство' });
		expect(pressureData(db).events.map((e) => [e.date, e.label])).toEqual([
			['2026-12-01', 'Начал лекарство'],
			['2026-12-20', 'Смена дозы']
		]);
		saveEvent(db, { id, date: '2026-12-21', label: 'Смена дозы' });
		expect(pressureData(db).events[1].date).toBe('2026-12-21');
		expect(() => saveEvent(db, { date: '2026-12-01', label: ' ' })).toThrow(/слово/);
		expect(() => saveEvent(db, { date: '1.12', label: 'Баня' })).toThrow(/дата/);
		deleteEvent(db, id);
		expect(pressureData(db).events).toHaveLength(1);
	});
	it('the weight is one: written in «Давление» or in «Питание», the same weighing in both', () => {
		const { db } = openDb(':memory:');
		const w = pressureData(db).factors.find((f) => f.source === 'weight')!;
		expect([w.name, w.unit, w.min, w.max, w.step, w.onChart]).toEqual(['Вес', 'кг', 30, 350, 0.1, false]);
		setWeight(db, '2026-12-09', 84.6);
		setDay(db, '2026-12-10', { values: { [w.id]: 84.25 } });
		expect(weights(db).map((p) => [p.date, p.kg])).toEqual([
			['2026-12-09', 84.6],
			['2026-12-10', 84.3]
		]);
		expect(pressureData(db).values.filter((v) => v.factorId === w.id).map((v) => [v.date, v.value])).toEqual([
			['2026-12-09', 84.6],
			['2026-12-10', 84.3]
		]);
		expect(() => setDay(db, '2026-12-10', { values: { [w.id]: 5 } })).toThrow(/30 до 350/);
		setDay(db, '2026-12-10', { values: { [w.id]: null } });
		expect(weights(db)).toHaveLength(1);
		// its kind and range stay; the name, the border and the chart are his
		saveFactor(db, { id: w.id, name: 'Вес утром', kind: 'number', unit: 'x', min: 0, max: 10, step: 1, threshold: 85, onChart: true });
		const after = pressureData(db).factors.find((f) => f.id === w.id)!;
		expect([after.name, after.unit, after.min, after.max, after.step, after.threshold, after.onChart, after.source]).toEqual(['Вес утром', 'кг', 30, 350, 0.1, 85, true, 'weight']);
		expect(() => saveFactor(db, { name: 'вес', kind: 'number', min: 0, max: 10, step: 1, threshold: 1 })).toThrow(/общий/);
	});
	it('the migration links the owner\'s own «Вес» of 0–10 to the weighings, keeping what looks like kilograms', () => {
		const dir = mkdtempSync(join(tmpdir(), 'bp-'));
		const before = join(dir, 'before');
		cpSync(resolve('drizzle'), before, { recursive: true });
		const jp = join(before, 'meta', '_journal.json');
		const j = JSON.parse(readFileSync(jp, 'utf8'));
		j.entries = j.entries.filter((e: { tag: string }) => e.tag < '0028');
		writeFileSync(jp, JSON.stringify(j));
		const file = join(dir, 'db.sqlite');
		const first = openDb(file, before);
		const raw = first.sqlite;
		const id = Number(raw.prepare("insert into bp_factors (name, kind, unit, min, max, step, threshold, sort_order) values ('Вес', 'number', '', 0, 10, 1, 1, 9)").run().lastInsertRowid);
		raw.prepare('insert into bp_factor_values (date, factor_id, value) values (?, ?, ?), (?, ?, ?), (?, ?, ?)').run('2026-12-05', id, 7, '2026-12-06', id, 86.4, '2026-12-07', id, 90);
		raw.prepare("insert into body_weights (date, kg) values ('2026-12-07', 85.2)").run();
		raw.close();
		const { db, sqlite } = openDb(file, resolve('drizzle'));
		const d = pressureData(db);
		const w = d.factors.filter((f) => f.source === 'weight');
		expect(w.map((f) => [f.id, f.name, f.unit, f.min, f.max, f.step, f.threshold])).toEqual([[id, 'Вес', 'кг', 30, 350, 0.1, 85]]);
		expect(d.values.filter((v) => v.factorId === id).map((v) => [v.date, v.value])).toEqual([
			['2026-12-06', 86.4],
			['2026-12-07', 85.2]
		]);
		sqlite.close();
	});
});
