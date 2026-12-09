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
