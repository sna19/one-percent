import { eq } from 'drizzle-orm';
import type { DateStr } from '../../dates.js';
import { isOutingPlace, type DayScenario } from '../../plan.js';
import { settingStr } from '../appSettings.js';
import type { Db } from '../db.js';
import { planDays } from '../schema.js';
import { InputError } from '../settings.js';

/** Spec 015, step 4: a day's scenario — «Выход» or «Ночная смена» (`plan_days`); read by the plan and by «Питание». */

/** the day's scenario, if any */
export function dayScenario(db: Db, date: DateStr): DayScenario | null {
	const r = db.select().from(planDays).where(eq(planDays.date, date)).get();
	return r ? { kind: r.scenario, place: r.place, slot: r.slot ?? 'dinner' } : null;
}

/** the kitchen's closing time of a day; a night shift has none */
export const kitchenCloseOf = (db: Db, date: DateStr): string | null => (dayScenario(db, date)?.kind === 'night' ? null : settingStr(db, 'food.kitchen_close'));

/** «Выход» / «Ночная смена» on a day, or off (`kind` null). One tap; the week is not rewritten */
export function setScenario(db: Db, date: DateStr, v: { kind?: unknown; place?: unknown; slot?: unknown }) {
	if (v.kind === null || v.kind === undefined) return void db.delete(planDays).where(eq(planDays.date, date)).run();
	if (v.kind !== 'outing' && v.kind !== 'night') throw new InputError('Нет такого сценария');
	if (v.place !== undefined && v.place !== null && !isOutingPlace(v.place)) throw new InputError('Нет такого места');
	if (v.slot !== undefined && v.slot !== 'lunch' && v.slot !== 'dinner') throw new InputError('Выход — на обед или на ужин');
	const was = dayScenario(db, date);
	const keep = was?.kind === v.kind ? was : null;
	const kind: DayScenario['kind'] = v.kind;
	const set = {
		scenario: kind,
		place: v.kind === 'outing' ? (v.place !== undefined ? (v.place as DayScenario['place']) : (keep?.place ?? null)) : null,
		slot: v.kind === 'outing' ? ((v.slot as DayScenario['slot'] | undefined) ?? keep?.slot ?? 'dinner') : null,
		updatedAt: new Date().toISOString()
	};
	db.insert(planDays)
		.values({ date, ...set })
		.onConflictDoUpdate({ target: planDays.date, set })
		.run();
}

