import type { DateStr } from './dates.js';
import type { Nutrients, Targets, TrendPoint } from './food.js';
import type { PlanDay } from './plan.js';

/**
 * Spec 014 «Программа питания», step 1 (13.12.2026): the owner's health as the program needs it. The catalogs here are
 * general (no person's numbers): which lab values can be written, which reminders a medicine or a result turns on.
 * The values themselves live only in the database. Nothing medical is computed from them: they are shown, not judged.
 */

export interface LabInfo {
	code: string;
	label: string;
	unit: string;
	/** decimals shown */
	d: number;
}
/** the lab values a program for the pressure, the weight and the lipids looks at, in the order a lab sheet has them */
export const LABS: LabInfo[] = [
	{ code: 'ldl', label: 'ЛПНП', unit: 'мг/дл', d: 0 },
	{ code: 'hdl', label: 'ЛПВП', unit: 'мг/дл', d: 0 },
	{ code: 'tg', label: 'Триглицериды', unit: 'мг/дл', d: 0 },
	{ code: 'non_hdl', label: 'Не-ЛПВП', unit: 'мг/дл', d: 0 },
	{ code: 'chol', label: 'Холестерин общий', unit: 'мг/дл', d: 0 },
	{ code: 'alt', label: 'АЛТ', unit: 'ед/л', d: 0 },
	{ code: 'ast', label: 'АСТ', unit: 'ед/л', d: 0 },
	{ code: 'ggt', label: 'ГГТ', unit: 'ед/л', d: 0 },
	{ code: 'hba1c', label: 'HbA1c', unit: '%', d: 1 },
	{ code: 'glucose', label: 'Глюкоза натощак', unit: 'мг/дл', d: 0 },
	{ code: 'uric', label: 'Мочевая кислота', unit: 'мг/дл', d: 1 },
	{ code: 'ferritin', label: 'Ферритин', unit: 'нг/мл', d: 0 },
	{ code: 'tsat', label: 'Насыщение трансферрина', unit: '%', d: 0 },
	{ code: 'vitd', label: 'Витамин D', unit: 'нг/мл', d: 1 },
	{ code: 'k', label: 'Калий', unit: 'ммоль/л', d: 1 },
	{ code: 'na', label: 'Натрий', unit: 'ммоль/л', d: 0 },
	{ code: 'creat', label: 'Креатинин', unit: 'мг/дл', d: 2 },
	{ code: 'egfr', label: 'рСКФ', unit: 'мл/мин', d: 0 }
];
export const LAB = Object.fromEntries(LABS.map((l) => [l.code, l])) as Record<string, LabInfo>;

/** what a medicine asks of food: the reminders it turns on (Spec 014, red lines A) */
export const MED_FLAGS = [
	{ key: 'k_retaining', label: 'Лекарство от давления, которое задерживает калий', hint: 'сартаны, ингибиторы АПФ: соль с калием и калиевые добавки — только с врачом' },
	{ key: 'grapefruit', label: 'Лекарство, с которым нельзя грейпфрут', hint: 'некоторые лекарства от давления и холестерина: грейпфрут и помело усиливают их' }
] as const;
/** what the tests found: the reminders they turn on (Spec 014, red lines B) */
export const CONDITION_FLAGS = [
	{ key: 'bp', label: 'Давление лечится', hint: 'соль — главное, что меняет еда' },
	{ key: 'lipids', label: 'Холестерин или триглицериды выше цели', hint: 'насыщенные жиры, сахар и алкоголь — меньше' },
	{ key: 'liver', label: 'Печень: АЛТ выше нормы', hint: 'сахар, соки и алкоголь — меньше' },
	{ key: 'sugar', label: 'Сахар у верхней границы', hint: 'белая мука и сладкое — меньше' },
	{ key: 'uric', label: 'Мочевая кислота высокая', hint: 'пиво, субпродукты и соки — меньше' },
	{ key: 'iron', label: 'Ферритин или железо высокие', hint: 'добавки железа — только по врачу' }
] as const;
export type MedFlag = (typeof MED_FLAGS)[number]['key'];
export type ConditionFlag = (typeof CONDITION_FLAGS)[number]['key'];

export interface HealthProfile {
	milestones: number[];
	medFlags: MedFlag[];
	conditionFlags: ConditionFlag[];
	nextLabDate: DateStr | null;
}
export const EMPTY_HEALTH: HealthProfile = { milestones: [], medFlags: [], conditionFlags: [], nextLabDate: null };

export interface LabValue {
	id: number;
	date: DateStr;
	code: string;
	value: number;
	unit: string;
}
/** a lab value as the program shows it: the last one and the one before, for the direction */
export interface LabLatest extends LabValue {
	prev: { date: DateStr; value: number } | null;
}

/** the last value of each code and the one before it, in the catalog's order (codes not in it last) */
export function latestLabs(list: LabValue[]): LabLatest[] {
	const by = new Map<string, LabValue[]>();
	for (const v of [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)) by.set(v.code, [...(by.get(v.code) ?? []), v]);
	const order = (c: string) => {
		const i = LABS.findIndex((l) => l.code === c);
		return i < 0 ? LABS.length : i;
	};
	return [...by.entries()]
		.sort((a, b) => order(a[0]) - order(b[0]))
		.map(([, vs]) => ({ ...vs[0], prev: vs[1] ? { date: vs[1].date, value: vs[1].value } : null }));
}

/** «104, 100; 95 и 90» → [104, 100, 95, 90]; a decimal comma is a comma inside a number only («99,5») */
export function parseMilestones(s: string): number[] | null {
	const parts = s
		.replace(/(\d),(\d)/g, '$1.$2')
		.split(/[^\d.]+/)
		.filter(Boolean);
	const out = parts.map(Number);
	if (out.some((n) => !Number.isFinite(n) || n < 35 || n > 300)) return null;
	return [...new Set(out)];
}

/** the milestones on the way down from the trend: the passed ones, the next and how far it is */
export function milestoneState(milestones: number[], trendKg: number | null, goalKg: number | null) {
	const all = [...new Set([...milestones, ...(goalKg ? [goalKg] : [])])].sort((a, b) => b - a);
	if (trendKg === null) return { all: all.map((kg) => ({ kg, passed: false })), next: all[0] ?? null, left: null };
	const next = all.find((kg) => kg < trendKg) ?? null;
	return {
		all: all.map((kg) => ({ kg, passed: kg >= trendKg })),
		next,
		left: next === null ? null : Math.round((trendKg - next) * 10) / 10
	};
}

// ── норма и факт ─────────────────────────────────────────────────────────────────────────────────

/** the day's norms of the program: «Питание»'s targets (one source) and the registry's limits */
export interface Norms extends Targets {
	/** sodium above it — a salty day */
	naMax: number;
	sat: number;
	sug: number;
}

/** how a nutrient is judged: a target to reach (protein, fibre, potassium), a limit not to pass, or the calories */
export type NormKind = 'reach' | 'limit' | 'kcal';
export type NormState = 'ok' | 'near' | 'over' | 'short';
export interface NormRow {
	key: 'kcal' | 'p' | 'fib' | 'na' | 'k' | 'sat' | 'sug';
	label: string;
	unit: string;
	kind: NormKind;
	fact: number;
	norm: number | null;
	/** sodium: the upper limit beyond the target */
	max?: number;
	state: NormState | null;
	/** a short line: «ещё 12 г», «сверх на 300 мг», «осталось 420 ккал» */
	note: string;
}

const NORM_ROWS: { key: NormRow['key']; label: string; unit: string; kind: NormKind }[] = [
	{ key: 'kcal', label: 'Калории', unit: 'ккал', kind: 'kcal' },
	{ key: 'p', label: 'Белок', unit: 'г', kind: 'reach' },
	{ key: 'fib', label: 'Клетчатка', unit: 'г', kind: 'reach' },
	{ key: 'na', label: 'Натрий', unit: 'мг', kind: 'limit' },
	{ key: 'k', label: 'Калий', unit: 'мг', kind: 'reach' },
	{ key: 'sat', label: 'Насыщенные жиры', unit: 'г', kind: 'limit' },
	{ key: 'sug', label: 'Сахара', unit: 'г', kind: 'limit' }
];

const n0 = (x: number) => Math.round(x).toLocaleString('ru-RU');

/**
 * The day's fact against the norms. A target to reach is fine from 100%, «short» below (not a fault before evening:
 * the words say how much is left); a limit is fine under 75%, «near» up to the target, «over» beyond it; sodium is
 * over only past its upper limit (between the target and the limit — near). Calories: near from 90%, over past 100%.
 */
export function normRows(fact: Nutrients, n: Norms): NormRow[] {
	return NORM_ROWS.map(({ key, label, unit, kind }) => {
		const v = fact[key] ?? 0;
		const norm = n[key];
		const row: NormRow = { key, label, unit, kind, fact: Math.round(v * 10) / 10, norm, state: null, note: '' };
		if (key === 'na') row.max = n.naMax;
		if (norm === null || norm <= 0) return row;
		if (kind === 'reach') {
			row.state = v >= norm ? 'ok' : 'short';
			row.note = v >= norm ? 'норма есть' : `ещё ${n0(norm - v)} ${unit}`;
		} else if (kind === 'kcal') {
			row.state = v > norm ? 'over' : v >= norm * 0.9 ? 'near' : 'ok';
			row.note = v > norm ? `на ${n0(v - norm)} ${unit} больше нормы` : `осталось ${n0(norm - v)} ${unit}`;
		} else {
			const top = row.max ?? norm;
			row.state = v > top ? 'over' : v > norm || v >= norm * 0.75 ? 'near' : 'ok';
			row.note = v > top ? `на ${n0(v - top)} ${unit} выше предела` : v > norm ? `выше цели, до предела ${n0(top - v)} ${unit}` : `до цели ${n0(norm - v)} ${unit}`;
		}
		return row;
	});
}
export const NORM_STATE_LABEL: Record<NormState, string> = { ok: 'в норме', near: 'близко', over: 'сверх', short: 'не добрано' };

/** what «Программа» gets: the day's norms and fact, the weight against its milestones, the lab values */
export interface ProgramDay {
	today: DateStr;
	/** the day's meals by the plan (step 3) */
	plan: PlanDay;
	norms: Norms;
	rows: NormRow[];
	/** something written in the journal today */
	logged: boolean;
	weight: {
		trendKg: number | null;
		weeklyKg: number | null;
		goalKg: number | null;
		milestones: { kg: number; passed: boolean }[];
		next: number | null;
		left: number | null;
		points: TrendPoint[];
	};
	health: HealthProfile;
	labs: LabLatest[];
	/** every value, for the profile screen's list */
	labList: LabValue[];
}

