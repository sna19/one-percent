import { and, asc, count, eq, sql } from 'drizzle-orm';
import { isDateStr } from '../dates.js';
import { readingError, WEIGHT, type BpDay, type BpEvent, type Factor, type FactorKind, type FactorValue, type Reading, type Slot } from '../pressure.js';
import type { Db } from './db.js';
import { bodyWeights, bpDays, bpEvents, bpFactors, bpFactorValues, bpReadings, foodLog } from './schema.js';
import { setting } from './appSettings.js';
import { setWeight } from './food/diary.js';
import { InputError } from './settings.js';

/** Blood pressure: the readings as taken, the days' notes and the factors' values. A year is a few thousand rows: all at once. */
export interface PressureData {
	readings: Reading[];
	days: BpDay[];
	/** all of them, the deleted ones too (marked): their history stays */
	factors: Factor[];
	values: FactorValue[];
	events: BpEvent[];
}

export function factorList(db: Db): Factor[] {
	return db
		.select()
		.from(bpFactors)
		.orderBy(asc(bpFactors.sortOrder), asc(bpFactors.id))
		.all()
		.map(({ createdAt: _, levels, ...f }) => ({ ...f, levels: levels ? (JSON.parse(levels) as string[]) : null }));
}

/**
 * The factors' values by day; the weight factor's are the body weighings (`body_weights`), the one record «Питание»
 * keeps too — what was written into it before it was linked stays in its table, unread.
 */
function factorValues(db: Db, factors: Factor[]): FactorValue[] {
	const weight = factors.find((f) => f.source === 'weight');
	const salt = factors.find((f) => f.source === 'salt');
	let list: FactorValue[] = db.select().from(bpFactorValues).orderBy(asc(bpFactorValues.date)).all();
	if (weight) {
		const kg = db.select({ date: bodyWeights.date, kg: bodyWeights.kg }).from(bodyWeights).all();
		list = [...list.filter((v) => v.factorId !== weight.id), ...kg.map((w) => ({ date: w.date, factorId: weight.id, value: w.kg }))];
	}
	if (salt) {
		// a day above the sodium limit in «Питание» is salty by itself (Spec 015); a tap marks the others
		const limit = setting(db, 'food.sodium_limit');
		const auto = saltyDays(db, limit);
		list = [...list.filter((v) => v.factorId !== salt.id || !auto.has(v.date)), ...[...auto].map((date) => ({ date, factorId: salt.id, value: 1, auto: true as const }))];
	}
	return list.sort((a, b) => a.date.localeCompare(b.date));
}

/** the days whose food in «Питание» went above the limit, mg of sodium */
function saltyDays(db: Db, limit: number): Set<string> {
	const rows = db
		.select({ date: foodLog.date })
		.from(foodLog)
		.groupBy(foodLog.date)
		.having(sql`coalesce(sum(${foodLog.na}), 0) > ${limit}`)
		.all();
	return new Set(rows.map((r) => r.date));
}

export function pressureData(db: Db): PressureData {
	const factors = factorList(db);
	return {
		readings: db.select().from(bpReadings).orderBy(asc(bpReadings.date), asc(bpReadings.time), asc(bpReadings.id)).all().map(({ createdAt: _, ...r }) => r),
		days: db.select().from(bpDays).orderBy(asc(bpDays.date)).all(),
		factors,
		values: factorValues(db, factors),
		events: db.select({ id: bpEvents.id, date: bpEvents.date, label: bpEvents.label }).from(bpEvents).orderBy(asc(bpEvents.date), asc(bpEvents.id)).all()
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
	invalid?: unknown;
}
function clean(b: ReadingInput) {
	if (!isDateStr(b.date)) throw new InputError('Неверная дата');
	if (b.slot !== 'morning' && b.slot !== 'evening') throw new InputError('Утро или вечер');
	if (typeof b.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) throw new InputError('Неверное время');
	const pulse = b.pulse === null || b.pulse === undefined || b.pulse === '' ? null : b.pulse;
	const err = readingError({ sys: b.sys, dia: b.dia, pulse });
	if (err) throw new InputError(err);
	const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 500) : null;
	return { date: b.date, slot: b.slot as Slot, time: b.time, sys: b.sys as number, dia: b.dia as number, pulse: pulse as number | null, note, invalid: b.invalid === true };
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

/** An event: a day (ahead too) and a few words; with an id — changed. */
export function saveEvent(db: Db, b: { id?: unknown; date?: unknown; label?: unknown }): number {
	if (!isDateStr(b.date)) throw new InputError('Неверная дата');
	const label = typeof b.label === 'string' ? b.label.trim().slice(0, 60) : '';
	if (!label) throw new InputError('Что было — хотя бы слово');
	if (b.id !== undefined && b.id !== null) {
		if (!Number.isInteger(b.id)) throw new InputError('Неверный идентификатор');
		const n = db.update(bpEvents).set({ date: b.date, label }).where(eq(bpEvents.id, b.id as number)).run().changes;
		if (!n) throw new InputError('Событие не найдено');
		return b.id as number;
	}
	return db.insert(bpEvents).values({ date: b.date, label }).returning({ id: bpEvents.id }).get().id;
}
export function deleteEvent(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	db.delete(bpEvents).where(eq(bpEvents.id, id as number)).run();
}

/** A value fits its factor: inside the range, on the step; a scale's level, yes/no as 1/0. */
export function valueError(f: Factor, v: unknown): string | null {
	if (typeof v !== 'number' || !Number.isFinite(v)) return `${f.name}: нужно число`;
	if (v < f.min || v > f.max) return `${f.name}: от ${f.min} до ${f.max}`;
	if (Math.abs((v - f.min) / f.step - Math.round((v - f.min) / f.step)) > 1e-9) return `${f.name}: шаг ${f.step}`;
	return null;
}

/** A day: its few words and its factors' values; only what is sent changes, null clears it. */
export function setDay(db: Db, date: unknown, patch: { note?: unknown; values?: unknown }) {
	if (!isDateStr(date)) throw new InputError('Неверная дата');
	if ('note' in patch) {
		const note = typeof patch.note === 'string' && patch.note.trim() ? patch.note.trim().slice(0, 500) : null;
		if (note === null) db.delete(bpDays).where(eq(bpDays.date, date)).run();
		else db.insert(bpDays).values({ date, note }).onConflictDoUpdate({ target: bpDays.date, set: { note } }).run();
	}
	if (patch.values && typeof patch.values === 'object') {
		const factors = new Map(factorList(db).map((f) => [f.id, f]));
		const entries = Object.entries(patch.values as Record<string, unknown>);
		for (const [k, v] of entries) {
			const f = factors.get(Number(k));
			if (!f) throw new InputError('Фактор не найден');
			if (v !== null && f.source !== 'weight') {
				const err = valueError(f, v);
				if (err) throw new InputError(err);
			}
		}
		db.transaction((tx) => {
			for (const [k, v] of entries) {
				// the weight goes where «Питание» keeps it: checked and rounded to tenths there
				if (factors.get(Number(k))!.source === 'weight') {
					setWeight(tx as unknown as Db, date, v);
					continue;
				}
				const where = and(eq(bpFactorValues.date, date), eq(bpFactorValues.factorId, Number(k)));
				if (v === null) tx.delete(bpFactorValues).where(where).run();
				else
					tx.insert(bpFactorValues)
						.values({ date, factorId: Number(k), value: v as number })
						.onConflictDoUpdate({ target: [bpFactorValues.date, bpFactorValues.factorId], set: { value: v as number } })
						.run();
			}
		});
	}
}

/** A factor as the settings send it: checked and brought to its kind's shape. */
export function saveFactor(db: Db, b: Record<string, unknown>): number {
	const name = typeof b.name === 'string' ? b.name.trim() : '';
	if (!name || name.length > 40) throw new InputError('Название — от 1 до 40 знаков');
	const kind = b.kind;
	if (kind !== 'number' && kind !== 'scale' && kind !== 'yesno') throw new InputError('Вид замера: число, шкала или да/нет');
	const lagDays = Number(b.lagDays ?? 0);
	if (!Number.isInteger(lagDays) || lagDays < 0 || lagDays > 14) throw new InputError('Действует после — от 0 до 14 дней');
	const weight = factorList(db).find((f) => f.source === 'weight');
	const isWeight = weight !== undefined && b.id !== undefined && b.id !== null && Number(b.id) === weight.id;
	if (!isWeight && weight && /^\s*вес(\s+тела)?\s*$/i.test(name)) throw new InputError(weight.archivedAt ? '«Вес» уже есть среди удалённых — верните его: он общий с «Питанием»' : '«Вес» уже есть — он общий с «Питанием»');
	const row = {
		name,
		kind: kind as FactorKind,
		unit: '',
		min: 0,
		max: 1,
		step: 1,
		levels: null as string | null,
		direction: 'above' as 'above' | 'below',
		threshold: 1,
		lagDays,
		onChart: b.onChart !== false
	};
	const salt = factorList(db).find((f) => f.source === 'salt');
	if (salt && b.id !== undefined && b.id !== null && Number(b.id) === salt.id && kind !== 'yesno') throw new InputError(`«${salt.name}» отмечается и по «Питанию» — только да / нет`);
	if (isWeight) {
		// the shared weight: its kind and range are those of the weighing; the name, the border, the lag and the chart are his
		const threshold = Number(b.threshold);
		if (!Number.isFinite(threshold) || threshold < WEIGHT.min || threshold > WEIGHT.max) throw new InputError(`Граница — от ${WEIGHT.min} до ${WEIGHT.max} кг`);
		Object.assign(row, { kind: 'number', unit: WEIGHT.unit, min: WEIGHT.min, max: WEIGHT.max, step: WEIGHT.step, threshold, direction: b.direction === 'below' ? 'below' : 'above' });
	} else if (kind === 'number') {
		const [min, max, step, threshold] = [b.min, b.max, b.step, b.threshold].map(Number);
		if (![min, max, step, threshold].every(Number.isFinite)) throw new InputError('Границы — числа');
		if (min >= max) throw new InputError('«От» меньше, чем «до»');
		if (step <= 0 || step > max - min) throw new InputError('Шаг больше нуля и не больше размаха');
		if (threshold < min || threshold > max) throw new InputError('Граница — внутри диапазона');
		Object.assign(row, { unit: typeof b.unit === 'string' ? b.unit.trim().slice(0, 10) : '', min, max, step, threshold, direction: b.direction === 'below' ? 'below' : 'above' });
	} else if (kind === 'scale') {
		const levels = Array.isArray(b.levels) ? b.levels.map((x) => String(x).trim()).filter(Boolean) : [];
		if (levels.length < 2 || levels.length > 6 || levels.some((x) => x.length > 20)) throw new InputError('Шкала — от 2 до 6 уровней, каждый до 20 знаков');
		const threshold = Number(b.threshold);
		if (!Number.isInteger(threshold) || threshold < 0 || threshold >= levels.length) throw new InputError('Граница — один из уровней');
		Object.assign(row, { levels: JSON.stringify(levels), max: levels.length - 1, threshold, direction: b.direction === 'below' ? 'below' : 'above' });
	}
	if (b.id !== undefined && b.id !== null) {
		const id = Number(b.id);
		const cur = factorList(db).find((f) => f.id === id);
		if (!cur) throw new InputError('Фактор не найден');
		const used = db.select({ n: count() }).from(bpFactorValues).where(eq(bpFactorValues.factorId, id)).get()!.n;
		if (used && cur.kind !== kind) throw new InputError('У фактора уже есть записи — вид замера не меняется; заведите новый');
		db.update(bpFactors).set(row).where(eq(bpFactors.id, id)).run();
		return id;
	}
	const last = factorList(db).at(-1)?.sortOrder ?? -1;
	return db
		.insert(bpFactors)
		.values({ ...row, sortOrder: last + 1 })
		.returning({ id: bpFactors.id })
		.get().id;
}

/** Deleted is hidden from the day and the chart; its history stays and it can come back. */
export function archiveFactor(db: Db, id: unknown, on: boolean) {
	if (!Number.isInteger(id)) throw new InputError('Неверный идентификатор');
	db.update(bpFactors)
		.set({ archivedAt: on ? new Date().toISOString() : null })
		.where(eq(bpFactors.id, id as number))
		.run();
}

export function orderFactors(db: Db, ids: unknown) {
	if (!Array.isArray(ids) || !ids.every(Number.isInteger)) throw new InputError('Ожидался список');
	db.transaction((tx) => ids.forEach((id, i) => tx.update(bpFactors).set({ sortOrder: i }).where(eq(bpFactors.id, id)).run()));
}
