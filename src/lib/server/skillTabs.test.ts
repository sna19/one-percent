import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { goals } from './schema.js';
import { createSkillTab, deleteSkillTab, listSkillTabs, orderSkillTabs, renameSkillTab, setGoalTab } from './skillTabs.js';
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
