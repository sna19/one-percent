import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { entries, goals, planItems, practices, weekPlans } from './schema.js';
import { loadSkillStats } from './skillStats.js';
import { createSkillTab, deleteSkillTab, listSkillTabs, orderSkillTabs, renameSkillTab, setGoalTab, setSkillTabSkin } from './skillTabs.js';
import { loadWeek } from './week.js';

describe('9.12.2026 tabs of «Навыки»', () => {
	it('the main tab is there; tabs are added, renamed, ordered; a goal goes into one; a deleted tab leaves its goals in «Остальное»', () => {
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const [vital] = listSkillTabs(db);
		expect(vital.name).toBe('Жизненно важные');
		const work = createSkillTab(db, '  Работа ');
		expect(() => createSkillTab(db, ' ')).toThrow('Назовите');
		renameSkillTab(db, work, 'Дело');
		orderSkillTabs(db, [work, vital.id]);
		expect(listSkillTabs(db).map((t) => t.name)).toEqual(['Дело', 'Жизненно важные']);
		const g = db.select().from(goals).get()!;
		setGoalTab(db, g.id, work);
		expect(() => setGoalTab(db, g.id, 999)).toThrow('Вкладка');
		const week = loadWeek(db, '2026-11-08', '2026-11-10');
		expect(week.tabs?.map((t) => t.id)).toEqual([work, vital.id]);
		expect(week.practices.filter((p) => p.goalId === g.id).every((p) => p.goalTabId === work)).toBe(true);
		expect(week.goals?.find((x) => x.id === g.id)?.tabId).toBe(work);
		deleteSkillTab(db, work);
		expect(db.select().from(goals).where(eq(goals.id, g.id)).get()!.skillTabId).toBeNull();
		expect(listSkillTabs(db).map((t) => t.id)).toEqual([vital.id]);
	});
});

describe('11.12.2026 a tab remembers its view; its statistics count only its skills', () => {
	it('the view of a tab is kept, checked, and cleared back to the common one', () => {
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const [t] = listSkillTabs(db);
		expect(t.skin).toBeNull();
		setSkillTabSkin(db, t.id, 'rings');
		expect(listSkillTabs(db)[0].skin).toBe('rings');
		expect(() => setSkillTabSkin(db, t.id, 'disco')).toThrow('вида');
		expect(() => setSkillTabSkin(db, 999, 'sky')).toThrow('Вкладка');
		setSkillTabSkin(db, t.id, null);
		expect(listSkillTabs(db)[0].skin).toBeNull();
	});
	it('statistics of a tab: its goals of growth only; «Остальное» — the goals in no tab', () => {
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const work = createSkillTab(db, 'Работа');
		const g = db.select().from(goals).where(eq(goals.kind, 'growth')).get()!;
		setGoalTab(db, g.id, work);
		const p = db.select().from(practices).where(eq(practices.goalId, g.id)).get()!;
		const [plan] = db.insert(weekPlans).values({ weekStart: '2026-12-06', status: 'confirmed', source: 'empty' }).returning().all();
		db.insert(planItems).values([{ weekPlanId: plan.id, practiceId: p.id, date: '2026-12-07' }, { weekPlanId: plan.id, practiceId: p.id, date: '2026-12-08' }]).run();
		db.insert(entries).values({ practiceId: p.id, date: '2026-12-07', amount: p.normDose, updatedAt: '2026-12-07T08:00:00Z' }).run();
		const s = loadSkillStats(db, work, 'month', '2026-12-10');
		expect(s.name).toBe('Работа');
		expect(s.skills.map((x) => x.goalId).every((id) => id === g.id)).toBe(true);
		expect(s.skills.find((x) => x.id === p.id)!.now).toMatchObject({ planned: 2, done: 1, share: 0.5 });
		expect(s.skills.find((x) => x.id === p.id)!.totalReps).toBe(1);
		const rest = loadSkillStats(db, 0, 'month', '2026-12-10');
		expect(rest.skills.some((x) => x.goalId === g.id)).toBe(false);
		expect(loadSkillStats(db, 'all', 'year', '2026-12-10').skills.some((x) => x.id === p.id)).toBe(true);
		expect(() => loadSkillStats(db, 999, 'month', '2026-12-10')).toThrow('Вкладка');
	});
});
