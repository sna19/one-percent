import { asc, eq } from 'drizzle-orm';
import type { SkillTab } from '../types.js';
import { SKINS } from '../skins/skins.js';
import type { Db } from './db.js';
import { goals, skillTabs } from './schema.js';
import { InputError, nextOrder, setOrder } from './settings.js';

/**
 * 9.12.2026 — the tabs of «Навыки»: each holds goals (a goal is in one tab or in none — then it is in
 * «Остальное», which the screen adds by itself). The first tab is the main one: the screen opens on it.
 */
export function listSkillTabs(db: Db): SkillTab[] {
	return db.select({ id: skillTabs.id, name: skillTabs.name, skin: skillTabs.skin }).from(skillTabs).orderBy(asc(skillTabs.sortOrder), asc(skillTabs.id)).all();
}

const nameOf = (v: unknown) => {
	const n = typeof v === 'string' ? v.trim().slice(0, 40) : '';
	if (!n) throw new InputError('Назовите вкладку');
	return n;
};
const tabExists = (db: Db, id: number) => !!db.select({ id: skillTabs.id }).from(skillTabs).where(eq(skillTabs.id, id)).get();

export function createSkillTab(db: Db, name: unknown): number {
	const [t] = db.insert(skillTabs).values({ name: nameOf(name), sortOrder: nextOrder(db, skillTabs) }).returning().all();
	return t.id;
}

export function renameSkillTab(db: Db, id: number, name: unknown) {
	const r = db.update(skillTabs).set({ name: nameOf(name) }).where(eq(skillTabs.id, id)).run();
	if (!r.changes) throw new InputError('Вкладка не найдена');
}

/** The tab goes; its goals stay and move to «Остальное». */
export function deleteSkillTab(db: Db, id: number) {
	db.transaction((tx) => {
		tx.update(goals).set({ skillTabId: null }).where(eq(goals.skillTabId, id)).run();
		tx.delete(skillTabs).where(eq(skillTabs.id, id)).run();
	});
}

/** 11.12.2026: the view the tab remembers (owner: «для этой вкладки он запомнит вид навыка»); null — the common one */
export function setSkillTabSkin(db: Db, id: number, skin: unknown) {
	if (skin !== null && !SKINS.some((s) => s.value === skin)) throw new InputError('Нет такого вида');
	const r = db
		.update(skillTabs)
		.set({ skin: skin as string | null })
		.where(eq(skillTabs.id, id))
		.run();
	if (!r.changes) throw new InputError('Вкладка не найдена');
}

export const orderSkillTabs = (db: Db, ids: number[]) => setOrder(db, 'skillTab', ids);

/** A goal into a tab; null — out of every tab («Остальное»). */
export function setGoalTab(db: Db, goalId: number, tabId: number | null) {
	if (tabId !== null && !tabExists(db, tabId)) throw new InputError('Вкладка не найдена');
	const r = db.update(goals).set({ skillTabId: tabId }).where(eq(goals.id, goalId)).run();
	if (!r.changes) throw new InputError('Цель не найдена');
}
