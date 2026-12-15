import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { addDays, weekDays, weekStart, type DateStr } from '../../dates.js';
import { trendOn } from '../../food.js';
import { milestoneState } from '../../health.js';
import type { PlanSummary } from '../../plan.js';
import { avg, sittings } from '../../pressure.js';
import { setting } from '../appSettings.js';
import type { Db } from '../db.js';
import { healthOf } from '../program.js';
import { bpReadings, foodLog, foodProfile } from '../schema.js';
import { InputError } from '../settings.js';
import { bodyOf } from './diary.js';
import { planDay } from './plan.js';

/**
 * Spec 015, step 6 — «Итоги недели» of the program: how the plan was kept, the weight against its milestones, the salt
 * against the pressure (for information, no conclusions), and — when the plan was kept and the weight stands — the
 * offer to lower the norm. The owner decides; all the numbers are in the registry.
 */

/** the days of a week the summary counts: up to yesterday (today is not over), all seven of a past week */
const countedDays = (start: DateStr, today: DateStr) => weekDays(start).filter((d) => d < today);

/** the plan kept: eaten by the plan (its dish or an alternative) of the meals with a dish; a free meal and an outing do not count */
function keeping(db: Db, days: DateStr[], today: DateStr) {
	let byPlan = 0;
	let other = 0;
	let unmarked = 0;
	let outings = 0;
	let nights = 0;
	for (const d of days) {
		const day = planDay(db, d, today);
		if (day.scenario?.kind === 'outing') outings++;
		if (day.scenario?.kind === 'night') nights++;
		for (const m of day.meals) {
			if (!m.dish) continue;
			if (m.status === 'eaten') byPlan++;
			else if (m.status === 'swapped') other++;
			else unmarked++;
		}
	}
	const all = byPlan + other + unmarked;
	return { byPlan, other, unmarked, outings, nights, share: byPlan + other ? Math.round((byPlan / all) * 100) : null };
}

/** sodium of the days with anything written, mg */
export function sodiumByDay(db: Db, from: DateStr, to: DateStr): Map<DateStr, number> {
	const rows = db
		.select({ date: foodLog.date, na: sql<number>`coalesce(sum(${foodLog.na}), 0)` })
		.from(foodLog)
		.where(and(gte(foodLog.date, from), lte(foodLog.date, to)))
		.groupBy(foodLog.date)
		.all();
	return new Map(rows.map((r) => [r.date as DateStr, r.na]));
}

/**
 * The salt against the pressure: a sitting of the evening answers the day's food, one of the morning — the day before's
 * (salt in the evening shows in the morning). Only the days with food written; fewer sittings than the registry's
 * minimum on either side — no average.
 */
function saltVsPressure(db: Db, days: DateStr[]) {
	const limit = setting(db, 'food.sodium_limit');
	const min = setting(db, 'food.salt_bp_min');
	const na = days.length ? sodiumByDay(db, days[0], days.at(-1)!) : new Map<DateStr, number>();
	const salty = new Set([...na].filter(([, v]) => v > limit).map(([d]) => d));
	const readings = days.length
		? db
				.select()
				.from(bpReadings)
				.where(and(gte(bpReadings.date, days[0]), lte(bpReadings.date, addDays(days.at(-1)!, 1))))
				.all()
				.map(({ createdAt: _, ...r }) => ({ ...r, date: r.date as DateStr }))
		: [];
	const after: { sys: number; dia: number; pulse: number | null }[] = [];
	const rest: typeof after = [];
	for (const s of sittings(readings)) {
		if (s.invalid) continue;
		const food = s.slot === 'morning' ? addDays(s.date, -1) : s.date;
		if (!na.has(food)) continue;
		(salty.has(food) ? after : rest).push(s);
	}
	const of = (list: typeof after) => {
		const a = list.length >= min ? avg(list) : null;
		return a ? { sys: a.sys, dia: a.dia, n: a.n } : null;
	};
	return { logged: na.size, salty: salty.size, limit, after: of(after), other: of(rest), sittings: { after: after.length, other: rest.length }, min };
}

/**
 * «Снизить норму»: the last `food.cut_weeks` whole weeks each kept the plan at `food.cut_adherence` % or more, the
 * weight's trend did not go down over them, the norm stood the same all that time (the profile not saved since) and
 * lowering it keeps above the floor (1500 kcal, 1200 for women — below it only with a doctor).
 */
export function cutOffer(db: Db, today: DateStr): PlanSummary['cut'] {
	const weeks = setting(db, 'food.cut_weeks');
	const need = setting(db, 'food.cut_adherence');
	const step = setting(db, 'food.cut_kcal');
	const first = addDays(weekStart(today), -7 * weeks);
	const shares: number[] = [];
	for (let i = 0; i < weeks; i++) {
		const s = keeping(db, weekDays(addDays(first, 7 * i)), today).share;
		if (s === null || s < need) return null;
		shares.push(s);
	}
	const body = bodyOf(db, today, today);
	const from = trendOn(body.points, addDays(first, -1));
	const to = trendOn(body.points, addDays(weekStart(today), -1));
	if (from === null || to === null || Math.round(to * 10) < Math.round(from * 10)) return null;
	const kcal = body.targets.kcal;
	if (kcal === null) return null;
	const floor = body.profile.sex === 'f' ? 1200 : 1500;
	if (kcal - step < floor) return null;
	const saved = db.select({ at: foodProfile.updatedAt }).from(foodProfile).where(eq(foodProfile.id, 1)).get()?.at;
	if (saved && saved.slice(0, 10) >= first) return null;
	return { from: kcal, to: kcal - step, weeks, share: Math.min(...shares), kgFrom: Math.round(from * 10) / 10, kgTo: Math.round(to * 10) / 10 };
}

/** the owner said «Снизить»: the norm becomes his own number, the offer's */
export function applyCut(db: Db, today: DateStr) {
	const cut = cutOffer(db, today);
	if (!cut) throw new InputError('Предложение уже не действует');
	db.insert(foodProfile)
		.values({ id: 1, kcalOverride: cut.to })
		.onConflictDoUpdate({ target: foodProfile.id, set: { kcalOverride: cut.to, updatedAt: new Date().toISOString() } })
		.run();
}

export function weekSummary(db: Db, date: DateStr, today: DateStr): PlanSummary {
	const start = weekStart(date);
	const days = countedDays(start, today);
	const body = bodyOf(db, today, today);
	const end = weekDays(start)[6];
	const from = trendOn(body.points, addDays(start, -1));
	const to = start <= today ? trendOn(body.points, end < today ? end : today) : null;
	const health = healthOf(db);
	const ms = milestoneState(health.milestones, to, body.profile.goalKg);
	const passed = from !== null && to !== null ? ms.all.filter((m) => m.kg < from && m.kg >= to).map((m) => m.kg) : [];
	return {
		start,
		days: days.length,
		plan: keeping(db, days, today),
		weight: { from, to, next: ms.next, left: ms.left, passed },
		salt: saltVsPressure(db, days),
		cut: start === weekStart(today) ? cutOffer(db, today) : null
	};
}
