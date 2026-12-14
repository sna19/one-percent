import { desc, eq } from 'drizzle-orm';
import { isDateStr, type DateStr } from '../dates.js';
import { sum } from '../food.js';
import {
	CONDITION_FLAGS,
	EMPTY_HEALTH,
	LAB,
	latestLabs,
	MED_FLAGS,
	milestoneState,
	normRows,
	type HealthProfile,
	type LabLatest,
	type LabValue,
	type Norms,
	type ProgramDay
} from '../health.js';
import { setting } from './appSettings.js';
import type { Db } from './db.js';
import { planDay } from './food/plan.js';
import { bodyOf, entriesOf } from './food/diary.js';
import { healthProfile, labResults } from './schema.js';
import { InputError } from './settings.js';

/**
 * Spec 014 «Программа питания», step 1: the health profile, the lab values and the program's day — «Питание»'s journal
 * against the norms, the weight against its milestones. The norms are one source: calories, protein and the sodium
 * target from «Вес и цели», fibre, potassium and the limits from the registry.
 */

const list = <T extends string>(raw: string, known: readonly { key: T }[]): T[] => {
	try {
		const v = JSON.parse(raw);
		return Array.isArray(v) ? v.filter((x): x is T => known.some((k) => k.key === x)) : [];
	} catch {
		return [];
	}
};

export function healthOf(db: Db): HealthProfile {
	const r = db.select().from(healthProfile).where(eq(healthProfile.id, 1)).get();
	if (!r) return { ...EMPTY_HEALTH };
	let milestones: number[] = [];
	try {
		const v = JSON.parse(r.milestones);
		if (Array.isArray(v)) milestones = v.filter((x) => typeof x === 'number' && Number.isFinite(x));
	} catch {
		/* kept empty */
	}
	return {
		milestones,
		medFlags: list(r.medFlags, MED_FLAGS),
		conditionFlags: list(r.conditionFlags, CONDITION_FLAGS),
		nextLabDate: isDateStr(r.nextLabDate) ? r.nextLabDate : null
	};
}

export function saveHealth(db: Db, b: Record<string, unknown>) {
	const flags = <T extends string>(v: unknown, known: readonly { key: T }[]): T[] => {
		if (!Array.isArray(v)) return [];
		return [...new Set(v)].filter((x): x is T => known.some((k) => k.key === x));
	};
	const ms = Array.isArray(b.milestones) ? b.milestones.map(Number) : [];
	if (ms.some((n) => !Number.isFinite(n) || n < 35 || n > 300) || ms.length > 12) throw new InputError('Вехи — вес от 35 до 300 кг, не больше 12');
	if (b.nextLabDate !== null && b.nextLabDate !== undefined && b.nextLabDate !== '' && !isDateStr(b.nextLabDate))
		throw new InputError('Дата проверки — в виде ГГГГ-ММ-ДД');
	const v = {
		milestones: JSON.stringify([...new Set(ms.map((n) => Math.round(n * 10) / 10))].sort((x, y) => y - x)),
		medFlags: JSON.stringify(flags(b.medFlags, MED_FLAGS)),
		conditionFlags: JSON.stringify(flags(b.conditionFlags, CONDITION_FLAGS)),
		nextLabDate: isDateStr(b.nextLabDate) ? b.nextLabDate : null
	};
	db.insert(healthProfile)
		.values({ id: 1, ...v })
		.onConflictDoUpdate({ target: healthProfile.id, set: { ...v, updatedAt: new Date().toISOString() } })
		.run();
}

export function labsOf(db: Db): LabValue[] {
	return db
		.select()
		.from(labResults)
		.orderBy(desc(labResults.date), desc(labResults.id))
		.all()
		.map((r) => ({ id: r.id, date: r.date as DateStr, code: r.code, value: r.value, unit: r.unit }));
}

export function addLab(db: Db, b: Record<string, unknown>): number {
	const info = typeof b.code === 'string' ? LAB[b.code] : undefined;
	if (!info) throw new InputError('Неизвестный анализ');
	if (!isDateStr(b.date)) throw new InputError('Дата анализа — в виде ГГГГ-ММ-ДД');
	const value = Number(typeof b.value === 'string' ? b.value.replace(',', '.') : b.value);
	if (!Number.isFinite(value) || value < 0 || value > 100_000) throw new InputError('Значение — число');
	const r = db.insert(labResults).values({ date: b.date, code: info.code, value, unit: info.unit }).returning({ id: labResults.id }).get();
	return r.id;
}

export function deleteLab(db: Db, id: unknown) {
	const n = Number(id);
	if (!Number.isInteger(n)) throw new InputError('Нет такого анализа');
	db.delete(labResults).where(eq(labResults.id, n)).run();
}

export function programDay(db: Db, today: DateStr): ProgramDay {
	const body = bodyOf(db, today, today);
	const norms: Norms = {
		...body.targets,
		naMax: setting(db, 'food.sodium_limit'),
		sat: setting(db, 'food.sat_fat'),
		sug: setting(db, 'food.sugar')
	};
	const entries = entriesOf(db, today);
	const health = healthOf(db);
	const ms = milestoneState(health.milestones, body.trendKg ?? body.points.at(-1)?.kg ?? null, body.profile.goalKg);
	const labList = labsOf(db);
	return {
		today,
		plan: planDay(db, today),
		norms,
		rows: normRows(sum(entries), norms),
		logged: entries.length > 0,
		weight: {
			trendKg: body.trendKg,
			weeklyKg: body.weeklyKg,
			goalKg: body.profile.goalKg,
			milestones: ms.all,
			next: ms.next,
			left: ms.left,
			points: body.points.slice(-90)
		},
		health,
		labs: latestLabs(labList),
		labList
	};
}
