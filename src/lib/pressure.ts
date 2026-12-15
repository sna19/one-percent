import { addDays, diffDays, type DateStr } from './dates.js';

/**
 * Blood pressure (owner 7.12.2026): «врач сказал замерять давление два раза в день, утром и вечером, а через две
 * недели показать… посмотреть графически тенденцию, указать что было в этот день (сколько кофе выпил,
 * переволновался, сколько спал)… период: сначала, за неделю/месяц/квартал. Моё стремление — к 120/80. Это и есть
 * принцип моего 1% — стремление к нормализации давления через запись и события». Since 11.12.2026 the aim on the
 * screen is the treatment's one, below 130/80, and 120/80 the norm's border (see TARGET). Pure logic, shared by the
 * server and the screen.
 */
export type Slot = 'morning' | 'evening';
export const SLOT_LABEL: Record<Slot, string> = { morning: 'утро', evening: 'вечер' };

export interface Reading {
	id: number;
	date: DateStr;
	slot: Slot;
	/** 'HH:MM' */
	time: string;
	sys: number;
	dia: number;
	pulse: number | null;
	note: string | null;
	/** taken after exertion or without five minutes' rest: shown grey, left out of every average (owner 11.12.2026) */
	invalid: boolean;
}
/** a reading as the form sends it */
export type ReadingInput = Omit<Reading, 'id'>;
/** a day's few words */
export interface BpDay {
	date: DateStr;
	note: string | null;
}
/**
 * Something that happened on a day, drawn as a vertical line across the chart (owner 11.12.2026: «отметки событий
 * вертикальными линиями: «начал лекарство», будущие смены дозы, ночная смена, пиво, баня, болезнь»). A day may be
 * ahead: a dose change planned.
 */
export interface BpEvent {
	id: number;
	date: DateStr;
	label: string;
}
export const EVENT_PRESETS = ['Начал лекарство', 'Смена дозы', 'Ночная смена', 'Пиво', 'Баня', 'Болезнь'] as const;

/** What may go with the pressure: defined in the settings (coffee, stress, sleep, a night shift…). */
export type FactorKind = 'number' | 'scale' | 'yesno';
export interface Factor {
	id: number;
	name: string;
	kind: FactorKind;
	unit: string;
	min: number;
	max: number;
	step: number;
	/** scale: the levels' names */
	levels: string[] | null;
	direction: 'above' | 'below';
	threshold: number;
	/** it acts this many days after, too */
	lagDays: number;
	onChart: boolean;
	sortOrder: number;
	archivedAt: string | null;
	/** weight: the body weighings shared with «Питание»; its kind and range are fixed */
	/** salt: «было» on its own on a day «Питание» counts above the sodium limit (`food.sodium_limit`) */
	source: 'weight' | 'salt' | null;
}
/** the shared weight: kilograms in tenths, the same range as the food diary's weighing */
export const WEIGHT = { unit: 'кг', min: 30, max: 350, step: 0.1 } as const;
export interface FactorValue {
	date: DateStr;
	factorId: number;
	value: number;
	/** set by «Питание», not by a tap (the salt) */
	auto?: true;
}
export const KIND_LABEL: Record<FactorKind, string> = { number: 'Число', scale: 'Шкала', yesno: 'Да / нет' };

/** «2 чаш», «немного», «да», «6,5 ч» */
export function valueLabel(f: Pick<Factor, 'kind' | 'unit' | 'levels'>, v: number): string {
	if (f.kind === 'yesno') return v ? 'да' : 'нет';
	if (f.kind === 'scale') return f.levels?.[Math.round(v)] ?? String(v);
	return `${String(v).replace('.', ',')}${f.unit ? ` ${f.unit}` : ''}`;
}
/** what «with it» means, in words: «2 чаш и больше», «меньше 6 ч», «от „немного“», «да» */
export function thresholdLabel(f: Pick<Factor, 'kind' | 'unit' | 'levels' | 'direction' | 'threshold'>): string {
	if (f.kind === 'yesno') return 'было';
	if (f.kind === 'scale') return f.direction === 'above' ? `«${valueLabel(f, f.threshold)}» и сильнее` : `слабее «${valueLabel(f, f.threshold)}»`;
	return f.direction === 'above' ? `${valueLabel(f, f.threshold)} и больше` : `меньше ${valueLabel(f, f.threshold)}`;
}
export const hits = (f: Pick<Factor, 'direction' | 'threshold'>, v: number) => (f.direction === 'above' ? v >= f.threshold : v < f.threshold);

/**
 * Each day's state for a factor: 'with' when it hit that day or within its after-days, 'without' when noted and not
 * hit (for yes/no an unmarked day is a «no»), absent when nothing is known.
 */
export function factorDays(f: Factor, values: FactorValue[], dates: DateStr[]): Map<DateStr, 'with' | 'without'> {
	const v = new Map(values.filter((x) => x.factorId === f.id).map((x) => [x.date, x.value]));
	const hitDays = [...v].filter(([, x]) => hits(f, x)).map(([d]) => d);
	const out = new Map<DateStr, 'with' | 'without'>();
	for (const d of dates) {
		if (hitDays.some((h) => h <= d && diffDays(h, d) <= f.lagDays)) out.set(d, 'with');
		else if (v.has(d) || f.kind === 'yesno') out.set(d, 'without');
	}
	return out;
}

/**
 * The aim of the treatment: below 130/80 (owner 11.12.2026: «целевую зону сделай полосой ниже 130/80. Это цель лечения,
 * а 120/80 — граница нормы. Сейчас всё выглядит хуже, чем есть»). The norm's border is drawn as a thin line.
 */
export const TARGET = { sys: 130, dia: 80 } as const;
export const NORM = { sys: 120, dia: 80 } as const;
/** what a home monitor can show; anything outside is a typo */
export const LIMITS = { sys: [60, 260], dia: [30, 160], pulse: [30, 220] } as const;
/** very high: measure again in a few minutes, and if it holds — a doctor */
export const isVeryHigh = (p: { sys: number; dia: number }) => p.sys >= 180 || p.dia >= 120;

/** before two in the afternoon is the morning's reading */
export const slotOf = (time: string): Slot => (Number(time.slice(0, 2)) < 14 ? 'morning' : 'evening');

/** What is wrong with a reading, in words, or null. */
export function readingError(r: { sys: unknown; dia: unknown; pulse?: unknown }): string | null {
	const ok = (x: unknown, [lo, hi]: readonly [number, number]) => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
	if (!ok(r.sys, LIMITS.sys)) return `Верхнее — от ${LIMITS.sys[0]} до ${LIMITS.sys[1]}`;
	if (!ok(r.dia, LIMITS.dia)) return `Нижнее — от ${LIMITS.dia[0]} до ${LIMITS.dia[1]}`;
	if ((r.sys as number) <= (r.dia as number)) return 'Верхнее должно быть больше нижнего';
	if (r.pulse != null && !ok(r.pulse, LIMITS.pulse)) return `Пульс — от ${LIMITS.pulse[0]} до ${LIMITS.pulse[1]}`;
	return null;
}

export interface Avg {
	sys: number;
	dia: number;
	pulse: number | null;
	n: number;
}
export function avg(list: { sys: number; dia: number; pulse: number | null }[]): Avg | null {
	if (!list.length) return null;
	const pulses = list.map((x) => x.pulse).filter((x): x is number => x !== null);
	const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
	return { sys: mean(list.map((x) => x.sys)), dia: mean(list.map((x) => x.dia)), pulse: pulses.length ? mean(pulses) : null, n: list.length };
}

/** below the aim on both numbers */
export const inTarget = (p: { sys: number; dia: number }) => p.sys < TARGET.sys && p.dia < TARGET.dia;

/**
 * One sitting: the readings of a day's morning or evening, averaged (a doctor asks for two or three in a row). The
 * readings marked invalid are left out; a sitting of invalid ones only is itself invalid — shown, never averaged.
 */
export interface Sitting extends Avg {
	date: DateStr;
	slot: Slot;
	/** the first reading's time */
	time: string;
	readings: Reading[];
	invalid: boolean;
	/** the spread of the readings averaged: the lowest and the highest of each number */
	min: { sys: number; dia: number };
	max: { sys: number; dia: number };
}
export function sittings(readings: Reading[]): Sitting[] {
	const m = new Map<string, Reading[]>();
	for (const r of readings) {
		const k = `${r.date}|${r.slot}`;
		m.set(k, [...(m.get(k) ?? []), r]);
	}
	return [...m.values()]
		.map((rs) => {
			rs.sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
			const valid = rs.filter((r) => !r.invalid);
			const use = valid.length ? valid : rs;
			return {
				...avg(use)!,
				date: rs[0].date,
				slot: rs[0].slot,
				time: rs[0].time,
				readings: rs,
				invalid: !valid.length,
				min: { sys: Math.min(...use.map((r) => r.sys)), dia: Math.min(...use.map((r) => r.dia)) },
				max: { sys: Math.max(...use.map((r) => r.sys)), dia: Math.max(...use.map((r) => r.dia)) }
			};
		})
		.sort((a, b) => a.date.localeCompare(b.date) || (a.slot === b.slot ? 0 : a.slot === 'morning' ? -1 : 1));
}

export type Period = 'all' | 'week' | 'month' | 'quarter';
export const PERIODS: { key: Period; label: string; days: number | null }[] = [
	{ key: 'all', label: 'С начала', days: null },
	{ key: 'week', label: 'Неделя', days: 7 },
	{ key: 'month', label: 'Месяц', days: 30 },
	{ key: 'quarter', label: 'Квартал', days: 91 }
];
/** the first day shown: the period back from today, or the first record */
export function periodFrom(p: Period, today: DateStr, first: DateStr | null): DateStr {
	const days = PERIODS.find((x) => x.key === p)?.days ?? null;
	if (days === null) return first && first < today ? first : today;
	return addDays(today, -(days - 1));
}

export interface Summary {
	all: Avg | null;
	morning: Avg | null;
	evening: Avg | null;
	/** valid sittings under the aim */
	inTarget: number;
	sittings: number;
	/** days with both a morning and an evening, of the days since the first record in the period (today only if done) */
	fullDays: number;
	days: number;
}
export function summary(list: Sitting[], from: DateStr, today: DateStr): Summary {
	const inside = list.filter((s) => s.date >= from && s.date <= today && !s.invalid);
	const slots = new Map<DateStr, Set<Slot>>();
	for (const s of inside) slots.set(s.date, (slots.get(s.date) ?? new Set()).add(s.slot));
	const full = [...slots.values()].filter((x) => x.size === 2).length;
	const first = inside[0]?.date ?? today;
	const todayDone = slots.get(today)?.size === 2;
	const days = inside.length ? diffDays(first, today) + (todayDone ? 1 : 0) : 0;
	return {
		all: avg(inside),
		morning: avg(inside.filter((s) => s.slot === 'morning')),
		evening: avg(inside.filter((s) => s.slot === 'evening')),
		inTarget: inside.filter(inTarget).length,
		sittings: inside.length,
		fullDays: full,
		days: Math.max(days, full)
	};
}

/**
 * What goes with higher numbers: the days with a factor (its after-days included) against the days without it, each
 * day as the mean of its sittings. Every factor is listed; `enough` only when both sides have at least two days —
 * fewer says nothing.
 */
export interface Effect {
	factor: Factor;
	with: Avg | null;
	without: Avg | null;
	enough: boolean;
	/** the difference is under 3/2 mmHg: no visible effect */
	flat: boolean;
}
export function effects(list: Sitting[], factors: Factor[], values: FactorValue[], from: DateStr, to: DateStr, min = 2): Effect[] {
	const byDay = new Map<DateStr, Sitting[]>();
	for (const s of list) if (s.date >= from && s.date <= to && !s.invalid) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
	const dates = [...byDay.keys()];
	return factors.map((f) => {
		const state = factorDays(f, values, dates);
		const yes = dates.filter((d) => state.get(d) === 'with').map((d) => avg(byDay.get(d)!)!);
		const no = dates.filter((d) => state.get(d) === 'without').map((d) => avg(byDay.get(d)!)!);
		const w = avg(yes);
		const wo = avg(no);
		const enough = yes.length >= min && no.length >= min;
		return { factor: f, with: w, without: wo, enough, flat: enough && Math.abs(w!.sys - wo!.sys) < 3 && Math.abs(w!.dia - wo!.dia) < 2 };
	});
}

/**
 * The 7 days' mean (owner 11.12.2026: «добавь среднее за 7 дней — именно по нему врачи оценивают домашние замеры, и это
 * главная линия»): for each day, the valid sittings of it and the six before; a day needs at least `min` of them.
 */
export interface Rolling {
	date: DateStr;
	sys: number;
	dia: number;
	n: number;
}
export function rolling7(list: Sitting[], dates: DateStr[], min = 3): Rolling[] {
	const valid = list.filter((s) => !s.invalid);
	return dates.flatMap((d) => {
		const win = valid.filter((s) => s.date <= d && diffDays(s.date, d) <= 6);
		if (win.length < min) return [];
		const a = avg(win)!;
		return [{ date: d, sys: a.sys, dia: a.dia, n: a.n }];
	});
}

/** «128/84» */
export const bp = (p: { sys: number; dia: number }) => `${p.sys}/${p.dia}`;
/** how far from the aim, «+8/+4»; null when under it */
export function over(p: { sys: number; dia: number }): string | null {
	if (inTarget(p)) return null;
	const f = (x: number) => (x > 0 ? `+${x}` : x === 0 ? '0' : `−${-x}`);
	return `${f(p.sys - TARGET.sys)}/${f(p.dia - TARGET.dia)}`;
}
