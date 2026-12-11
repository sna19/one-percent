import { and, asc, eq, gte, inArray, isNull, lte, max, or, sql, count } from 'drizzle-orm';
import type { DateStr } from '../dates.js';
import { REST_TAB } from '../today.js';
import { periodRange, skillStats, type SkillStats, type StatsPeriod } from '../skillStats.js';
import type { Db } from './db.js';
import { categories, entries, goals, planItems, practices, skillTabs } from './schema.js';
import { InputError } from './settings.js';

/**
 * 11.12.2026 — the statistics of one tab of «Навыки» (`tab`: a tab's id, 0 — «Остальное», 'all' — every skill).
 * Skills are the practices of goals of growth; a practice deleted later stays in the period it was marked or planned.
 */
export function loadSkillStats(db: Db, tab: number | 'all', period: StatsPeriod, today: DateStr): SkillStats & { name: string } {
	const tabs = db.select({ id: skillTabs.id, name: skillTabs.name }).from(skillTabs).all();
	let name = 'Навыки';
	let where = eq(goals.kind, 'growth');
	if (tab !== 'all') {
		if (tab === REST_TAB) {
			name = 'Остальное';
			const ids = tabs.map((t) => t.id);
			where = and(where, ids.length ? or(isNull(goals.skillTabId), sql`${goals.skillTabId} not in (${sql.join(ids, sql`, `)})`) : sql`1`)!;
		} else {
			const t = tabs.find((x) => x.id === tab);
			if (!t) throw new InputError('Вкладка не найдена');
			name = t.name;
			where = and(where, eq(goals.skillTabId, tab))!;
		}
	}
	const r = periodRange(period, today);
	const rows = db
		.select({
			id: practices.id,
			title: practices.title,
			goalId: goals.id,
			goalTitle: goals.title,
			color: categories.color,
			unit: practices.unit,
			minDose: practices.minDose,
			normDose: practices.normDose,
			createdOn: sql<string>`substr(${practices.createdAt}, 1, 10)`,
			archived: sql<number>`(${practices.archivedAt} is not null or ${goals.archivedAt} is not null or ${goals.status} != 'active')`
		})
		.from(practices)
		.innerJoin(goals, eq(goals.id, practices.goalId))
		.innerJoin(categories, eq(categories.id, goals.categoryId))
		.where(and(where, isNull(categories.archivedAt)))
		.orderBy(asc(practices.sortOrder), asc(practices.id))
		.all();
	const ids = rows.map((p) => p.id);
	const span = <T>(q: () => T[]) => (ids.length ? q() : []);
	const plan = span(() =>
		db
			.select({ p: planItems.practiceId, d: planItems.date })
			.from(planItems)
			.where(and(inArray(planItems.practiceId, ids), gte(planItems.date, r.prevFrom), lte(planItems.date, today)))
			.all()
	);
	const marks = span(() =>
		db
			.select({ p: entries.practiceId, d: entries.date, a: entries.amount })
			.from(entries)
			.where(and(inArray(entries.practiceId, ids), gte(entries.date, r.prevFrom), lte(entries.date, today)))
			.all()
	);
	// all time: the days at or above the minimum — the repetitions and the last of them
	const counted = span(() =>
		db
			.select({ p: entries.practiceId, n: count(), last: max(entries.date) })
			.from(entries)
			.innerJoin(practices, eq(practices.id, entries.practiceId))
			.where(and(inArray(entries.practiceId, ids), lte(entries.date, today), sql`${entries.amount} > 0`, sql`${entries.amount} >= ${practices.minDose}`))
			.groupBy(entries.practiceId)
			.all()
	);
	const active = new Set([...plan.map((x) => x.p), ...marks.filter((m) => m.a > 0).map((m) => m.p)]);
	const shown = rows.filter((p) => !p.archived || active.has(p.id)).map(({ archived: _, ...p }) => p);
	const stats = skillStats(
		{
			practices: shown,
			planned: new Set(plan.map((x) => `${x.p}|${x.d}`)),
			amount: new Map(marks.map((m) => [`${m.p}|${m.d}`, m.a])),
			lastDone: new Map(counted.filter((c) => c.last).map((c) => [c.p, c.last as string])),
			totalReps: new Map(counted.map((c) => [c.p, c.n]))
		},
		period,
		today
	);
	return { ...stats, name };
}
