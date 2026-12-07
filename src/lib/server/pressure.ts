import { asc, eq } from 'drizzle-orm';
import { isDateStr } from '../dates.js';
import { readingError, type BpDay, type Reading, type Slot } from '../pressure.js';
import type { Db } from './db.js';
import { bpDays, bpReadings } from './schema.js';
import { InputError } from './settings.js';

/** Blood pressure: the readings as taken and the days' notes (coffee, stress, sleep). A year is ~1500 rows: all at once. */
export interface PressureData {
	readings: Reading[];
	days: BpDay[];
}

export function pressureData(db: Db): PressureData {
	return {
		readings: db.select().from(bpReadings).orderBy(asc(bpReadings.date), asc(bpReadings.time), asc(bpReadings.id)).all().map(({ createdAt: _, ...r }) => r),
		days: db.select().from(bpDays).orderBy(asc(bpDays.date)).all()
	};
}

export interface ReadingInput {
	date: unknown;
	slot: unknown;
	time: unknown;
	sys: unknown;
	dia: unknown;
	pulse?: unknown;
	note?: unknown;
}
function clean(b: ReadingInput) {
	if (!isDateStr(b.date)) throw new InputError('Неверная дата');
	if (b.slot !== 'morning' && b.slot !== 'evening') throw new InputError('Утро или вечер');
	if (typeof b.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) throw new InputError('Неверное время');
	const pulse = b.pulse === null || b.pulse === undefined || b.pulse === '' ? null : b.pulse;
	const err = readingError({ sys: b.sys, dia: b.dia, pulse });
	if (err) throw new InputError(err);
	const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 500) : null;
	return { date: b.date, slot: b.slot as Slot, time: b.time, sys: b.sys as number, dia: b.dia as number, pulse: pulse as number | null, note };
}

export function addReading(db: Db, b: ReadingInput): number {
	return db.insert(bpReadings).values(clean(b)).returning({ id: bpReadings.id }).get().id;
}

export function updateReading(db: Db, id: unknown, b: ReadingInput) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	const n = db.update(bpReadings).set(clean(b)).where(eq(bpReadings.id, id as number)).run().changes;
	if (!n) throw new InputError('Замер не найден');
}

export function deleteReading(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	db.delete(bpReadings).where(eq(bpReadings.id, id as number)).run();
}

/** A day's notes: only the fields sent change; null clears one; an empty day is not kept. */
export function setDay(db: Db, date: unknown, patch: Record<string, unknown>) {
	if (!isDateStr(date)) throw new InputError('Неверная дата');
	const cur: BpDay = db.select().from(bpDays).where(eq(bpDays.date, date)).get() ?? { date, coffee: null, stress: null, sleep: null, note: null };
	const next = { ...cur };
	const num = (v: unknown, lo: number, hi: number, step: number, what: string) => {
		if (v === null) return null;
		if (typeof v !== 'number' || v < lo || v > hi || Math.abs(v / step - Math.round(v / step)) > 1e-9) throw new InputError(what);
		return v;
	};
	if ('coffee' in patch) next.coffee = num(patch.coffee, 0, 20, 1, 'Кофе — от 0 до 20 чашек');
	if ('stress' in patch) next.stress = num(patch.stress, 0, 2, 1, 'Волнение — 0, 1 или 2');
	if ('sleep' in patch) next.sleep = num(patch.sleep, 0, 16, 0.5, 'Сон — от 0 до 16 часов, по полчаса');
	if ('note' in patch) next.note = typeof patch.note === 'string' && patch.note.trim() ? patch.note.trim().slice(0, 500) : null;
	if (next.coffee === null && next.stress === null && next.sleep === null && next.note === null) {
		db.delete(bpDays).where(eq(bpDays.date, date)).run();
		return;
	}
	db.insert(bpDays).values(next).onConflictDoUpdate({ target: bpDays.date, set: { coffee: next.coffee, stress: next.stress, sleep: next.sleep, note: next.note } }).run();
}
