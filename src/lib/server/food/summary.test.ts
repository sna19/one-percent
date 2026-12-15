import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { addDays, weekDays, type DateStr } from '../../dates.js';
import { openDb, type Db } from '../db.js';
import { addReading, pressureData, setDay } from '../pressure.js';
import { foodLog, foodProfile } from '../schema.js';
import { saveProfile, setWeight } from './diary.js';
import { ateOther, eatPlanned, planDay } from './plan.js';
import { setScenario } from './scenario.js';
import { applyCut, cutOffer, weekSummary } from './summary.js';

// invented numbers only: a made-up profile, made-up weighings and readings
const SUN = '2026-03-08';
const MON = '2026-03-09';
const TUE = '2026-03-10';
const WED = '2026-03-11';

const food = (db: Db, date: DateStr, na: number) => db.insert(foodLog).values({ date, meal: 'lunch', ref: 'quick', name: 'тест', amount: 1, kcal: 300, na }).run();
const reading = (db: Db, date: DateStr, slot: 'morning' | 'evening', sys: number, dia: number) =>
	addReading(db, { date, slot, time: slot === 'morning' ? '07:30' : '21:00', sys, dia, pulse: 70 });
/** every meal with a dish of the day eaten by the plan */
const eatAll = (db: Db, date: DateStr) => {
	for (const m of planDay(db, date).meals) if (m.dish) eatPlanned(db, date, m.slot);
};

describe('«Итоги недели» of the program', () => {
	it('the plan kept: up to yesterday, an outing and the free meal not counted', () => {
		const { db } = openDb(':memory:');
		eatPlanned(db, SUN, 'breakfast');
		eatPlanned(db, MON, 'lunch');
		ateOther(db, MON, 'dinner');
		setScenario(db, TUE, { kind: 'outing', slot: 'dinner' });
		eatPlanned(db, WED, 'breakfast'); // today: not counted
		const s = weekSummary(db, WED, WED);
		expect(s.days).toBe(3);
		const withDish = [SUN, MON, TUE].flatMap((d) => planDay(db, d, WED).meals.filter((m) => m.dish)).length;
		expect(s.plan.byPlan).toBe(2);
		expect(s.plan.other).toBe(1);
		expect(s.plan.unmarked).toBe(withDish - 3);
		expect(s.plan.outings).toBe(1);
		expect(s.plan.share).toBe(Math.round((2 / withDish) * 100));
		expect(weekSummary(db, SUN, SUN).days).toBe(0);
		expect(weekSummary(openDb(':memory:').db, WED, WED).plan.share).toBeNull();
	});

	it('the salt against the pressure: the evening answers the day, the morning the day before', () => {
		const { db } = openDb(':memory:');
		food(db, SUN, 3000);
		food(db, MON, 500);
		food(db, TUE, 2600);
		reading(db, SUN, 'evening', 140, 90); // Sunday: salty
		reading(db, MON, 'morning', 136, 88); // after Sunday: salty
		reading(db, MON, 'evening', 124, 80); // Monday: not
		reading(db, TUE, 'morning', 122, 78); // after Monday: not
		reading(db, TUE, 'evening', 138, 86); // Tuesday: salty
		const s = weekSummary(db, WED, WED).salt;
		expect(s).toMatchObject({ logged: 3, salty: 2, sittings: { after: 3, other: 2 } });
		expect(s.after).toEqual({ sys: 138, dia: 88, n: 3 });
		expect(s.other).toEqual({ sys: 123, dia: 79, n: 2 });
	});

	it('too few sittings on a side — no average', () => {
		const { db } = openDb(':memory:');
		food(db, SUN, 3000);
		food(db, MON, 500);
		reading(db, SUN, 'evening', 140, 90);
		reading(db, MON, 'evening', 124, 80);
		reading(db, TUE, 'morning', 122, 78);
		const s = weekSummary(db, WED, WED).salt;
		expect(s.after).toBeNull();
		expect(s.other).not.toBeNull();
	});

	it('the weight against the milestones', () => {
		const { db } = openDb(':memory:');
		for (let i = 1; i <= 20; i++) setWeight(db, addDays(SUN, -i), 90);
		for (const d of [SUN, MON, TUE]) setWeight(db, d, 85);
		const w = weekSummary(db, WED, WED).weight;
		expect(w.from).toBe(90);
		expect(w.to!).toBeLessThan(90);
		expect(w.next).toBeNull();
	});

	it('the plan kept two weeks, the weight standing — the offer to lower the norm; taken once', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 175, kcalOverride: 2000 });
		db.update(foodProfile).set({ updatedAt: '2026-01-01T00:00:00Z' }).where(eq(foodProfile.id, 1)).run();
		for (let i = 1; i <= 30; i++) setWeight(db, addDays(SUN, -i), 90);
		const weeks = [addDays(SUN, -14), addDays(SUN, -7)].flatMap((s) => weekDays(s));
		for (const d of weeks) eatAll(db, d);
		expect(cutOffer(db, WED)).toMatchObject({ from: 2000, to: 1900, weeks: 2, share: 100 });
		expect(weekSummary(db, WED, WED).cut).not.toBeNull();
		expect(weekSummary(db, addDays(WED, -7), WED).cut).toBeNull();
		applyCut(db, WED);
		expect(db.select().from(foodProfile).get()!.kcalOverride).toBe(1900);
		expect(cutOffer(db, WED)).toBeNull();
		expect(() => applyCut(db, WED)).toThrow(/не действует/);
	});

	it('no offer when the weight goes down or the plan was not kept', () => {
		const { db } = openDb(':memory:');
		saveProfile(db, { sex: 'm', birthYear: 1980, heightCm: 175, kcalOverride: 2000 });
		db.update(foodProfile).set({ updatedAt: '2026-01-01T00:00:00Z' }).where(eq(foodProfile.id, 1)).run();
		for (let i = 1; i <= 30; i++) setWeight(db, addDays(SUN, -i), 80 + i * 0.1);
		const weeks = [addDays(SUN, -14), addDays(SUN, -7)].flatMap((s) => weekDays(s));
		for (const d of weeks) eatAll(db, d);
		expect(cutOffer(db, WED)).toBeNull();
		const { db: db2 } = openDb(':memory:');
		saveProfile(db2, { sex: 'm', birthYear: 1980, heightCm: 175, kcalOverride: 2000 });
		db2.update(foodProfile).set({ updatedAt: '2026-01-01T00:00:00Z' }).where(eq(foodProfile.id, 1)).run();
		for (let i = 1; i <= 30; i++) setWeight(db2, addDays(SUN, -i), 90);
		expect(cutOffer(db2, WED)).toBeNull();
	});

	it('«Солёная еда» in the pressure: set by «Питание» above the limit, by a tap on other days', () => {
		const { db } = openDb(':memory:');
		const salt = pressureData(db).factors.find((f) => f.source === 'salt')!;
		expect(salt.kind).toBe('yesno');
		food(db, SUN, 3000);
		food(db, MON, 500);
		setDay(db, MON, { values: { [salt.id]: 1 } });
		setDay(db, SUN, { values: { [salt.id]: 1 } });
		const v = pressureData(db).values.filter((x) => x.factorId === salt.id);
		expect(v).toEqual([
			{ date: SUN, factorId: salt.id, value: 1, auto: true },
			{ date: MON, factorId: salt.id, value: 1 }
		]);
	});
});
