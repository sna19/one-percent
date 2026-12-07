import { addDays, diffDays, type DateStr } from './dates.js';

/**
 * Blood pressure (owner 7.12.2026): «врач сказал замерять давление два раза в день, утром и вечером, а через две
 * недели показать… посмотреть графически тенденцию, указать что было в этот день (сколько кофе выпил,
 * переволновался, сколько спал)… период: сначала, за неделю/месяц/квартал. Моё стремление — к 120/80. Это и есть
 * принцип моего 1% — стремление к нормализации давления через запись и события». Pure logic, shared by the server
 * and the screen.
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
}
/** a reading as the form sends it */
export type ReadingInput = Omit<Reading, 'id'>;
export interface BpDay {
	date: DateStr;
	coffee: number | null;
	/** 0 calm · 1 some · 2 strong */
	stress: number | null;
	sleep: number | null;
	note: string | null;
}
export const STRESS_LABEL = ['спокойно', 'немного', 'сильно'] as const;

/** the owner's aim */
export const TARGET = { sys: 120, dia: 80 } as const;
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

/** at or under the aim on both numbers */
export const inTarget = (p: { sys: number; dia: number }) => p.sys <= TARGET.sys && p.dia <= TARGET.dia;

/** One sitting: the readings of a day's morning or evening, averaged (a doctor asks for two or three in a row). */
export interface Sitting extends Avg {
	date: DateStr;
	slot: Slot;
	/** the first reading's time */
	time: string;
	readings: Reading[];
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
			return { ...avg(rs)!, date: rs[0].date, slot: rs[0].slot, time: rs[0].time, readings: rs };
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
	/** sittings at or under the aim */
	inTarget: number;
	sittings: number;
	/** days with both a morning and an evening, of the days since the first record in the period (today only if done) */
	fullDays: number;
	days: number;
}
export function summary(list: Sitting[], from: DateStr, today: DateStr): Summary {
	const inside = list.filter((s) => s.date >= from && s.date <= today);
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
 * What goes with higher numbers: the days with a thing against the days without it, each day as the mean of its
 * sittings. Only when both sides have at least two days — fewer says nothing.
 */
export interface Effect {
	key: 'stress' | 'coffee' | 'sleep';
	label: string;
	yes: string;
	no: string;
	with: Avg;
	without: Avg;
}
export function effects(list: Sitting[], days: BpDay[], from: DateStr, to: DateStr, min = 2): Effect[] {
	const byDay = new Map<DateStr, Sitting[]>();
	for (const s of list) if (s.date >= from && s.date <= to) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
	const dayAvg = (d: DateStr) => avg(byDay.get(d) ?? []);
	const rules: { key: Effect['key']; label: string; yes: string; no: string; test: (d: BpDay) => boolean | null }[] = [
		{ key: 'stress', label: 'Волнение', yes: 'в дни с волнением', no: 'в спокойные', test: (d) => (d.stress === null ? null : d.stress > 0) },
		{ key: 'coffee', label: 'Кофе', yes: '2 чашки и больше', no: '0–1 чашка', test: (d) => (d.coffee === null ? null : d.coffee >= 2) },
		{ key: 'sleep', label: 'Сон', yes: 'меньше 6 ч', no: '6 ч и больше', test: (d) => (d.sleep === null ? null : d.sleep < 6) }
	];
	const out: Effect[] = [];
	for (const r of rules) {
		const yes: Avg[] = [];
		const no: Avg[] = [];
		for (const d of days) {
			const a = dayAvg(d.date);
			const t = r.test(d);
			if (!a || t === null) continue;
			(t ? yes : no).push(a);
		}
		if (yes.length < min || no.length < min) continue;
		out.push({ key: r.key, label: r.label, yes: r.yes, no: r.no, with: avg(yes)!, without: avg(no)! });
	}
	return out;
}

/** «128/84» */
export const bp = (p: { sys: number; dia: number }) => `${p.sys}/${p.dia}`;
/** how far over the aim, «+8/+4»; null when at or under it */
export function over(p: { sys: number; dia: number }): string | null {
	if (inTarget(p)) return null;
	const f = (x: number) => (x > 0 ? `+${x}` : x === 0 ? '0' : `−${-x}`);
	return `${f(p.sys - TARGET.sys)}/${f(p.dia - TARGET.dia)}`;
}
