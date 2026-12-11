import { addDays, weekStart, type DateStr } from './dates.js';
import { counts, daysWithout, depth } from './rules.js';

/**
 * 11.12.2026 — «Статистика» of one tab of «Навыки» (owner: «открыть статистику навыка для этой группы-вкладки…
 * что я должен увидеть, какой тренд»). The concept's scales (CONCEPT §6): a month — a cell is a day, the colour
 * its depth; a quarter and half a year — a cell is a week, the colour the share of the plan done; a year — a cell
 * is a month. Consistency counts only what was planned (a week out of the plan is a pause, not a miss) and is
 * compared with yourself — the period before. No streaks, no red: a miss is information («не пропускай дважды»).
 * Today's plan counts only once it is done: the day is not over.
 */
export type StatsPeriod = 'month' | 'quarter' | 'half' | 'year';
export const STATS_PERIODS: { key: StatsPeriod; label: string; before: string }[] = [
	{ key: 'month', label: 'Месяц', before: 'прошлые 4 недели' },
	{ key: 'quarter', label: 'Квартал', before: 'прошлый квартал' },
	{ key: 'half', label: 'Полгода', before: 'прошлое полугодие' },
	{ key: 'year', label: 'Год', before: 'прошлый год' }
];
export const isStatsPeriod = (v: unknown): v is StatsPeriod => STATS_PERIODS.some((p) => p.key === v);

/** every threshold of the screen, to be tuned after some weeks of use (as REVIEW for «Итоги недели») */
export const STATS = {
	/** a weekday is weak when less than this share of its plan was done (as REVIEW.WEAK_DAY) */
	WEAK_DAY: 0.5,
	/** a weekday needs this many planned sessions to be called weak */
	WEAK_DAY_MIN: 3,
	/** «тяжело»: less than this share of the plan … */
	HEAVY: 0.5,
	/** … over at least this many planned sessions */
	HEAVY_MIN: 4,
	/** «держится»: at least this share … */
	SOLID: 0.85,
	/** … over at least this many planned sessions */
	SOLID_MIN: 8,
	/** «реже, чем раньше»: the share fell by this much against the period before */
	DROP: 0.15,
	/** a change smaller than this reads as «как раньше» */
	FLAT: 0.05,
	/** the beginning: fewer repetitions in all than this — regularity matters, not the share */
	NEW_REPS: 10,
	/** the smoothed line: the mean over this many cells of the trend */
	SMOOTH: 4,
	/** «N дн. без» is shown from this many days */
	WITHOUT: 3
} as const;

export interface Bucket {
	key: DateStr;
	from: DateStr;
	to: DateStr;
	label: string;
	/** the whole cell is after today */
	future: boolean;
}

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const ddmm = (d: DateStr) => `${d.slice(8)}.${d.slice(5, 7)}`;
const monthStart = (d: DateStr, back = 0) => {
	const [y, m] = d.split('-').map(Number);
	const t = new Date(Date.UTC(y, m - 1 - back, 1));
	return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-01`;
};
const monthEnd = (first: DateStr) => addDays(monthStart(addDays(first, 32)), -1);

function weeks(from: DateStr, n: number, today: DateStr): Bucket[] {
	return Array.from({ length: n }, (_, i) => {
		const s = addDays(from, 7 * i);
		return { key: s, from: s, to: addDays(s, 6), label: ddmm(s), future: s > today };
	});
}

/** the period's days, its cells for the matrix and for the trend, and the period before it of the same length */
export function periodRange(period: StatsPeriod, today: DateStr) {
	if (period === 'year') {
		const from = monthStart(today, 11);
		const months = Array.from({ length: 12 }, (_, i) => {
			const s = monthStart(today, 11 - i);
			return { key: s, from: s, to: monthEnd(s), label: MONTHS[Number(s.slice(5, 7)) - 1], future: s > today };
		});
		return { from, to: today, prevFrom: monthStart(today, 23), prevTo: addDays(from, -1), cells: months, trend: months };
	}
	const n = period === 'month' ? 4 : period === 'quarter' ? 13 : 26;
	const from = addDays(weekStart(today), -7 * (n - 1));
	const trend = weeks(from, n, today);
	const cells =
		period === 'month'
			? Array.from({ length: 7 * n }, (_, i) => {
					const d = addDays(from, i);
					return { key: d, from: d, to: d, label: String(Number(d.slice(8))), future: d > today };
				})
			: trend;
	return { from, to: today, prevFrom: addDays(from, -7 * n), prevTo: addDays(from, -1), cells, trend };
}

export interface StatPractice {
	id: number;
	title: string;
	goalId: number;
	goalTitle: string;
	color: string;
	unit: string;
	minDose: number;
	normDose: number;
	createdOn: DateStr;
}
export interface StatsInput {
	practices: StatPractice[];
	/** `${practiceId}|${date}` of the plan, from the period before to today */
	planned: Set<string>;
	/** `${practiceId}|${date}` → the day's amount, the same span */
	amount: Map<string, number>;
	/** all time: the last day counted, up to today */
	lastDone: Map<number, DateStr>;
	/** all time: the days counted (≥ the minimum) */
	totalReps: Map<number, number>;
}

export interface Agg {
	planned: number;
	/** planned and done */
	done: number;
	/** done without a plan */
	bonus: number;
	/** days counted, planned or not */
	reps: number;
	/** done / planned; null — nothing was planned (a pause) */
	share: number | null;
}
export interface TrendPoint extends Bucket, Agg {
	/** the mean of the last SMOOTH cells with a plan */
	smooth: number | null;
}
export interface WeekdayStat {
	/** 0 Sunday … 6 Saturday */
	dow: number;
	planned: number;
	done: number;
	share: number | null;
	weak: boolean;
}
export interface Recovery {
	/** planned days missed */
	misses: number;
	/** a miss followed by a done planned day */
	back: number;
	/** a miss followed by a miss — «дважды» */
	twice: number;
}
export interface Part {
	now: Agg;
	prev: Agg;
	/** now.share − prev.share; null when either is unknown */
	delta: number | null;
	trend: TrendPoint[];
	weekdays: WeekdayStat[];
	recovery: Recovery;
}
export type SkillStatus = 'pause' | 'new' | 'fading' | 'heavy' | 'solid' | 'ok';
export interface Cell {
	key: DateStr;
	/** a day: 0, 0.5 (minimum), 1 (norm), 1.5 (over); a week or a month: the share of the plan done, 0…1 */
	value: number;
	/** a day: it was planned; a week or a month: sessions planned */
	planned: number;
	/** done without a plan */
	bonus: number;
	future: boolean;
}
export interface SkillStat extends Part {
	id: number;
	title: string;
	goalId: number;
	goalTitle: string;
	color: string;
	unit: string;
	/** the amount marked in the period, in the skill's unit */
	volume: number;
	daysWithout: number;
	totalReps: number;
	status: SkillStatus;
	cells: Cell[];
}
export interface SkillStats {
	period: StatsPeriod;
	from: DateStr;
	to: DateStr;
	cells: Bucket[];
	all: Part;
	skills: SkillStat[];
}

const dowOf = (d: DateStr) => new Date(`${d}T00:00:00Z`).getUTCDay();
const shareOf = (done: number, planned: number) => (planned ? done / planned : null);

/** one skill's days of a span, today's plan only when done */
function* daysOf(p: StatPractice, a: DateStr, b: DateStr, today: DateStr, x: StatsInput) {
	for (let d = a; d <= b && d <= today; d = addDays(d, 1)) {
		const did = counts(x.amount.get(`${p.id}|${d}`), p);
		const plan = x.planned.has(`${p.id}|${d}`) && (did || d < today);
		yield { d, did, plan };
	}
}

function agg(ps: StatPractice[], a: DateStr, b: DateStr, today: DateStr, x: StatsInput): Agg {
	let planned = 0,
		done = 0,
		bonus = 0,
		reps = 0;
	for (const p of ps)
		for (const { did, plan } of daysOf(p, a, b, today, x)) {
			if (did) reps++;
			if (plan) {
				planned++;
				if (did) done++;
			} else if (did) bonus++;
		}
	return { planned, done, bonus, reps, share: shareOf(done, planned) };
}

function part(ps: StatPractice[], r: ReturnType<typeof periodRange>, today: DateStr, x: StatsInput): Part {
	const now = agg(ps, r.from, r.to, today, x);
	const prev = agg(ps, r.prevFrom, r.prevTo, today, x);
	const raw = r.trend.map((b) => ({ ...b, ...agg(ps, b.from, b.to, today, x) }));
	const trend = raw.map((b, i) => {
		const win = raw.slice(Math.max(0, i - STATS.SMOOTH + 1), i + 1).filter((w) => !w.future);
		const pl = win.reduce((s, w) => s + w.planned, 0);
		return { ...b, smooth: b.future ? null : shareOf(win.reduce((s, w) => s + w.done, 0), pl) };
	});
	const wd = Array.from({ length: 7 }, (_, dow) => ({ dow, planned: 0, done: 0 }));
	const recovery: Recovery = { misses: 0, back: 0, twice: 0 };
	for (const p of ps) {
		const seq: boolean[] = [];
		for (const { d, did, plan } of daysOf(p, r.from, r.to, today, x)) {
			if (!plan) continue;
			wd[dowOf(d)].planned++;
			if (did) wd[dowOf(d)].done++;
			seq.push(did);
		}
		seq.forEach((did, i) => {
			if (did) return;
			recovery.misses++;
			if (i + 1 < seq.length) seq[i + 1] ? recovery.back++ : recovery.twice++;
		});
	}
	const weekdays = wd.map((w) => {
		const share = shareOf(w.done, w.planned);
		return { ...w, share, weak: share !== null && w.planned >= STATS.WEAK_DAY_MIN && share < STATS.WEAK_DAY };
	});
	return { now, prev, delta: now.share !== null && prev.share !== null ? now.share - prev.share : null, trend, weekdays, recovery };
}

/** what a skill's numbers say, the first that fits: a pause, the beginning, rarer than before, too heavy, holding */
export function statusOf(s: Pick<SkillStat, 'now' | 'prev' | 'delta' | 'totalReps'>): SkillStatus {
	if (!s.now.planned) return 'pause';
	if (s.totalReps < STATS.NEW_REPS) return 'new';
	if (s.delta !== null && s.delta <= -STATS.DROP) return 'fading';
	if (s.now.share !== null && s.now.planned >= STATS.HEAVY_MIN && s.now.share < STATS.HEAVY) return 'heavy';
	if (s.now.share !== null && s.now.planned >= STATS.SOLID_MIN && s.now.share >= STATS.SOLID) return 'solid';
	return 'ok';
}

export function skillStats(x: StatsInput, period: StatsPeriod, today: DateStr): SkillStats {
	const r = periodRange(period, today);
	const skills = x.practices.map((p): SkillStat => {
		const pp = part([p], r, today, x);
		let volume = 0;
		for (const { d } of daysOf(p, r.from, r.to, today, x)) volume += Math.max(0, x.amount.get(`${p.id}|${d}`) ?? 0);
		const cells = r.cells.map((c): Cell => {
			if (period === 'month') {
				const a = x.amount.get(`${p.id}|${c.key}`);
				const plan = x.planned.has(`${p.id}|${c.key}`);
				return { key: c.key, value: depth(a, p), planned: plan ? 1 : 0, bonus: !plan && counts(a, p) ? 1 : 0, future: c.future };
			}
			const g = agg([p], c.from, c.to, today, x);
			return { key: c.key, value: g.share ?? 0, planned: g.planned, bonus: g.bonus, future: c.future };
		});
		const totalReps = x.totalReps.get(p.id) ?? 0;
		const base = { ...pp, totalReps };
		return {
			id: p.id,
			title: p.title,
			goalId: p.goalId,
			goalTitle: p.goalTitle,
			color: p.color,
			unit: p.unit,
			...pp,
			volume: Math.round(volume * 100) / 100,
			daysWithout: daysWithout(x.lastDone.get(p.id) ?? null, p.createdOn, today),
			totalReps,
			status: statusOf(base),
			cells
		};
	});
	return { period, from: r.from, to: r.to, cells: r.cells, all: part(x.practices, r, today, x), skills };
}
