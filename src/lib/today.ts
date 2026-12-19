import type { DateStr } from './dates.js';
import { groupDaysWithout, groupPractices, type AmountOf, type IsPlanned } from './groups.js';
import { counts, priority } from './rules.js';
import type { PracticeView } from './types.js';

/** Spec 004 — the working screen of the day, built from the plan and the marks. */
export interface TodayLists {
	/** planned for today, not done yet */
	todo: PracticeView[];
	/** done today (≥ min), planned or bonus */
	done: { p: PracticeView; bonus: boolean }[];
	/** everything else that is active: tapping one is a bonus; recommended ones first (task 12) */
	other: PracticeView[];
	/** «по плану X из Y» for today, in practices */
	plannedDone: number;
	planned: number;
	/** goal to do first, among goals with unfinished plan today */
	top: string | undefined;
	/** Spec 012 A: the goal of `top`, for its link */
	topGoalId: number | undefined;
}

export function todayLists(
	practices: PracticeView[],
	today: DateStr,
	isPlanned: IsPlanned,
	amountOf: AmountOf,
	/** Spec 010 «Ротация»: weeks the goal was paused by plan do not add to its N */
	pausedOf?: (goalId: number) => ReadonlySet<DateStr> | undefined
): TodayLists {
	const todo: PracticeView[] = [];
	const done: TodayLists['done'] = [];
	const other: PracticeView[] = [];
	let planned = 0;
	for (const p of practices) {
		const plan = isPlanned(p.id, today);
		const did = counts(amountOf(p.id, today), p);
		if (plan) planned++;
		if (did) done.push({ p, bonus: !plan });
		else if (plan) todo.push(p);
		else other.push(p);
	}
	// task 12: recommended first, each group in the common order (a stable sort keeps it)
	other.sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended));
	const plannedDone = done.filter((d) => !d.bonus).length;
	const best = priority(
		groupPractices(todo, 'goal').map((g) => ({
			id: g.practices[0].goalId,
			title: g.title,
			// the goal's whole history, not only today's unfinished practices
			n: groupDaysWithout(
				{ ...g, practices: practices.filter((p) => p.goalId === g.practices[0].goalId) },
				today,
				pausedOf
			),
			doneToday: false
		}))
	);
	return { todo, done, other, plannedDone, planned, top: best?.title, topGoalId: best?.id };
}

export const DAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** «Пн, 9 ноября» */
export function dayTitle(d: DateStr): string {
	const [y, m, day] = d.split('-').map(Number);
	return `${DAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]}, ${day} ${MONTHS[m - 1]}`;
}

/** «мин 5 · норма 15 мин» or «норма 1 трен» */
export function doseHint(p: Pick<PracticeView, 'minDose' | 'normDose' | 'unit'>): string {
	return p.minDose < p.normDose ? `мин ${p.minDose} · норма ${p.normDose} ${p.unit}` : `норма ${p.normDose} ${p.unit}`;
}

/**
 * «Порядок»: a list on Today shows a subset of practices. Its new order goes into the slots its
 * members held in the overall order, so practices not in the list keep their places.
 */
export function mergeOrder(all: number[], subsetNew: number[]): number[] {
	const inSubset = new Set(subsetNew);
	const queue = [...subsetNew];
	return all.map((id) => (inSubset.has(id) ? queue.shift()! : id));
}

/** Moves `id` to position `to` within `ids`. */
export function moveTo(ids: number[], id: number, to: number): number[] {
	const rest = ids.filter((x) => x !== id);
	rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
	return rest;
}

/**
 * 9.12.2026: what a tap on a skill makes the day's amount. A counter (water) adds its step — a glass a tap, past
 * the norm too; any other skill toggles: nothing → the norm, counted → nothing.
 */
export function tapAmount(p: Pick<PracticeView, 'minDose' | 'normDose' | 'tapStep'>, a: number | undefined | null): number {
	if (p.tapStep) return Math.round(((a ?? 0) + p.tapStep) * 100) / 100;
	return counts(a ?? undefined, p) ? 0 : p.normDose;
}

/** 9.12.2026: the tab «Остальное» — goals in no tab (or in one that is gone). */
export const REST_TAB = 0;

/** The tab a practice is shown in on «Навыки». */
export function tabOf(p: Pick<PracticeView, 'goalTabId'>, tabIds: Set<number>): number {
	return p.goalTabId != null && tabIds.has(p.goalTabId) ? p.goalTabId : REST_TAB;
}

/** The tabs of the strip: the owner's in their order, then «Остальное» — only when some practice is left there. */
export function skillTabStrip(tabs: { id: number; name: string }[], practices: Pick<PracticeView, 'goalTabId'>[]): { id: number; name: string }[] {
	if (!tabs.length) return [];
	const ids = new Set(tabs.map((t) => t.id));
	return practices.some((p) => tabOf(p, ids) === REST_TAB) ? [...tabs, { id: REST_TAB, name: 'Остальное' }] : tabs;
}

/**
 * 19.12.2026 (owner): «Добавь первой группу Все и покажи все навыки из всех групп. Все можешь сделать как имоджи…
 * Порядок определяется по порядку групп, а затем внутри группы». Not a stored tab: the strip puts it first.
 */
export const ALL_TAB = -1;
export const ALL_TAB_LABEL = '🌐';

/** «Все»: by the strip's order of tabs («Остальное» last), then by the practices' own order within a tab. */
export function byTabs<T>(items: T[], pOf: (x: T) => Pick<PracticeView, 'id' | 'goalTabId'>, strip: { id: number }[], tabIds: Set<number>, order: number[]): T[] {
	const rank = new Map(strip.map((t, i) => [t.id, i]));
	const pos = new Map(order.map((id, i) => [id, i]));
	const key = (x: T) => {
		const p = pOf(x);
		return [rank.get(tabOf(p, tabIds)) ?? strip.length, pos.get(p.id) ?? 0];
	};
	return [...items].sort((a, b) => {
		const [ra, pa] = key(a);
		const [rb, pb] = key(b);
		return ra - rb || pa - pb;
	});
}

/**
 * Where a dragged card may land in «Все»: within its own tab only (a skill's tab is its goal's — a drag does not move
 * goals). `to` is the index among the others; returns it clamped to the run of cards of the same tab.
 */
export function clampToGroup(ids: number[], id: number, to: number, groupOf: (id: number) => number): number {
	const others = ids.filter((x) => x !== id);
	const g = groupOf(id);
	const idx = others.map((x, i) => (groupOf(x) === g ? i : -1)).filter((i) => i >= 0);
	if (!idx.length) return ids.indexOf(id);
	return Math.max(idx[0], Math.min(to, idx[idx.length - 1] + 1));
}

/**
 * 19.12.2026 (owner): «Моя недельная цель по аэробике — 150 мин… главный показатель этого навыка». The week's sum
 * against the target, and where the week should be by now if spread evenly (`pace`, through `today`): the mark on the
 * bar. A past week is judged whole, a future one has no pace yet.
 */
export interface WeekProgress {
	done: number;
	target: number;
	/** the even share of the target by the end of today */
	pace: number;
	/** days of the week gone, today included: 0–7 */
	elapsed: number;
	/** the week holds today: the pace mark is shown (a past week is judged whole, a future one has not begun) */
	current: boolean;
}

export function weekProgress(target: number | null | undefined, days: DateStr[], today: DateStr, amountOf: (d: DateStr) => number | null | undefined): WeekProgress | null {
	if (!target || target <= 0 || !days.length) return null;
	const done = Math.round(days.reduce((s, d) => s + (amountOf(d) ?? 0), 0) * 100) / 100;
	const elapsed = days.filter((d) => d <= today).length;
	return { done, target, pace: (target * elapsed) / days.length, elapsed, current: days.includes(today) };
}

/** 10.12.2026: the average number of repetitions before a habit runs by itself (Lally 2010, Singh 2024) */
export const HABIT_REPS = 66;

/** «Повторений: 23 из ~66 до автоматизма» — what to expect, so a hard start is not read as failure. */
export function habitHorizon(n: number): string {
	if (n >= HABIT_REPS) return `Повторений: ${n}. Обычно к этому времени действие уже идёт само; у кого-то это дольше — до 250 дней.`;
	return `Повторений: ${n} из ~${HABIT_REPS} — столько в среднем нужно, чтобы действие пошло само. Разброс большой: от 18 до 254; один пропуск не мешает.`;
}
