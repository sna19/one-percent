import { describe, expect, it } from 'vitest';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { InputError, loadSettings, moveItem, saveFormat, savePlanLimit, savePractice, setArchived, setPracticeOrder, setOrder, setRecommended } from './settings.js';
import { practices } from './schema.js';
import { eq } from 'drizzle-orm';
import { loadWeek } from './week.js';

const form = (o: Record<string, string | number>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, String(v));
	return f;
};

function setup() {
	const { db } = openDb(':memory:');
	seedIfEmpty(db);
	return db;
}

describe('settings', () => {
	it('adds a practice at the end and rejects min > norm', () => {
		const db = setup();
		savePractice(db, form({ title: 'Медитация', goalId: 1, unit: 'мин', minDose: 2, normDose: 10 }));
		expect(loadWeek(db, '2026-11-01', '2026-11-07').practices.at(-1)?.title).toBe('Медитация');
		expect(() => savePractice(db, form({ title: 'X', goalId: 1, unit: 'мин', minDose: 5, normDose: 2 }))).toThrow(
			InputError
		);
	});

	it('9–10.12.2026: the practice screen sends a counter, the hard point and the cue; other forms keep them', () => {
		const db = setup();
		const base = { id: 1, title: 'Итальянский', goalId: 1, unit: 'мин', minDose: 5, normDose: 15 };
		savePractice(db, form({ ...base, tapStep: '1', edge: '  Глаголы прошедшего времени ', anchor: 'После кофе' }));
		const p = () => loadWeek(db, '2026-11-01', '2026-11-07').practices.find((x) => x.id === 1)!;
		expect(p()).toMatchObject({ tapStep: 1, edge: 'Глаголы прошедшего времени', anchor: 'После кофе' });
		savePractice(db, form(base));
		expect(p()).toMatchObject({ tapStep: 1, edge: 'Глаголы прошедшего времени', anchor: 'После кофе' });
		savePractice(db, form({ ...base, tapStep: '', edge: '', anchor: '' }));
		expect(p()).toMatchObject({ tapStep: null, edge: '', anchor: '' });
		expect(() => savePractice(db, form({ ...base, tapStep: '-2' }))).toThrow(InputError);
	});

	it('10.12.2026: repetitions — days with at least the minimum', async () => {
		const { setEntry, repetitions } = await import('./entries.js');
		const db = setup();
		setEntry(db, 1, '2026-11-02', 15);
		setEntry(db, 1, '2026-11-03', 2);
		setEntry(db, 1, '2026-11-04', 5);
		expect(repetitions(db, 1)).toBe(2);
	});

	it('archived practice, goal or category leaves the main screen and comes back on restore', () => {
		const db = setup();
		const titles = () => loadWeek(db, '2026-11-01', '2026-11-07').practices.map((p) => p.title);
		setArchived(db, form({ kind: 'practice', id: 3 }), true);
		expect(titles()).not.toContain('HBR');
		setArchived(db, form({ kind: 'practice', id: 3 }), false);
		expect(titles()).toContain('HBR');
		setArchived(db, form({ kind: 'category', id: 2 }), true);
		expect(titles()).not.toContain('Спорт');
	});

	it('moves a practice up and down', () => {
		const db = setup();
		const order = () => loadSettings(db).practices.map((p) => p.id);
		moveItem(db, form({ id: 3, dir: -1 }));
		expect(order()).toEqual([1, 3, 2, 4]);
		moveItem(db, form({ id: 1, dir: -1 }));
		expect(order()).toEqual([1, 3, 2, 4]);
		moveItem(db, form({ id: 1, dir: 1 }));
		expect(order()).toEqual([3, 1, 2, 4]);
	});
});

describe('formats', () => {
	it('practice gets a format; archived format reads as none', () => {
		const db = setup();
		savePractice(db, form({ id: 3, title: 'HBR', goalId: 3, formatId: 3, unit: 'стр', minDose: 1, normDose: 3 }));
		const hbr = () => loadWeek(db, '2026-11-01', '2026-11-07').practices.find((p) => p.id === 3)!;
		expect(hbr().formatName).toBe('Чтение');
		setArchived(db, form({ kind: 'format', id: 3 }), true);
		expect(hbr().formatId).toBeNull();
		savePractice(db, form({ id: 3, title: 'HBR', goalId: 3, formatId: '', unit: 'стр', minDose: 1, normDose: 3 }));
		setArchived(db, form({ kind: 'format', id: 3 }), false);
		expect(hbr().formatId).toBeNull();
	});

	it('creates, renames and reorders formats', () => {
		const db = setup();
		saveFormat(db, form({ name: 'Подкасты' }));
		saveFormat(db, form({ id: 1, name: 'Разговор' }));
		const names = () => loadSettings(db).formats.map((f) => f.name);
		expect(names()).toEqual(['Разговор', 'Аудиокниги', 'Чтение', 'Спорт', 'Подкасты']);
		moveItem(db, form({ kind: 'format', id: 5, dir: -1 }));
		expect(names()).toEqual(['Разговор', 'Аудиокниги', 'Чтение', 'Подкасты', 'Спорт']);
	});

	it('moving skips archived neighbours', () => {
		const db = setup();
		setArchived(db, form({ kind: 'practice', id: 2 }), true);
		moveItem(db, form({ id: 3, dir: -1 }));
		expect(loadSettings(db).practices.filter((p) => !p.archivedAt).map((p) => p.id)).toEqual([3, 1, 4]);
	});
});

describe('planning settings', () => {
	it('usual days and plan limit', () => {
		const db = setup();
		const f = form({ id: 4, title: 'Спорт', goalId: 4, unit: 'трен', minDose: 1, normDose: 1 });
		f.append('defaultDays', '6');
		f.append('defaultDays', '1');
		f.append('defaultDays', '5');
		savePractice(db, f);
		expect(loadSettings(db).practices.find((p) => p.id === 4)!.defaultDays).toBe('1,5,6');
		savePlanLimit(db, form({ limit: '8' }));
		expect(loadSettings(db).planLimit).toBe(8);
		savePlanLimit(db, form({ limit: '' }));
		expect(loadSettings(db).planLimit).toBeNull();
		expect(() => savePlanLimit(db, form({ limit: '-1' }))).toThrow(InputError);
	});
});

describe('day plan flags', () => {
	it('two practice toggles, off unless checked', () => {
		const db = setup();
		const f = form({ id: 3, title: 'HBR', goalId: 3, unit: 'стр', minDose: 1, normDose: 3, showNoteFull: 'on' });
		savePractice(db, f);
		const p = loadSettings(db).practices.find((x) => x.id === 3)!;
		expect([p.showNoteFull, p.checklistMarks]).toEqual([true, false]);
	});
});

describe('setPracticeOrder', () => {
	it('puts given ids first, keeps the rest after, ignores unknown ids', () => {
		const db = setup();
		setArchived(db, form({ kind: 'practice', id: 2 }), true);
		setPracticeOrder(db, [4, 1, 99, 3]);
		expect(loadSettings(db).practices.map((p) => p.id)).toEqual([4, 1, 3, 2]);
		expect(() => setPracticeOrder(db, ['x' as unknown as number])).toThrow(InputError);
	});
});

describe('setOrder for every list', () => {
	it('goals and categories reorder; unknown kind is rejected', () => {
		const db = setup();
		setOrder(db, 'goal', [4, 3]);
		expect(loadSettings(db).goals.map((g) => g.id)).toEqual([4, 3, 1, 2]);
		setOrder(db, 'category', [2, 1]);
		expect(loadSettings(db).categories.map((c) => c.id)).toEqual([2, 1]);
		expect(() => setOrder(db, 'entry', [1])).toThrow(InputError);
	});
});

describe('settings tree', async () => {
	const { createPractice, createGoal, applyTreeDrop } = await import('./settings.js');
	it('creates in place and moves between parents', () => {
		const db = setup();
		const pid = createPractice(db, 2);
		expect(loadSettings(db).practices.find((p) => p.id === pid)?.goalId).toBe(2);
		const gid = createGoal(db, 2);
		expect(loadSettings(db).goals.find((g) => g.id === gid)?.categoryId).toBe(2);
		applyTreeDrop(db, { practiceGoal: { id: 3, goalId: 4 }, practiceOrder: [4, 3, 1, 2, pid] });
		const ps = loadSettings(db).practices;
		expect(ps.find((p) => p.id === 3)?.goalId).toBe(4);
		expect(ps.map((p) => p.id)).toEqual([4, 3, 1, 2, pid]);
		applyTreeDrop(db, { goalCategory: { id: 1, categoryId: 2 } });
		expect(loadSettings(db).goals.find((g) => g.id === 1)?.categoryId).toBe(2);
		expect(() => createPractice(db, 99)).toThrow(InputError);
	});
});

describe('setRecommended (task 12)', () => {
	it('turns the star on and off; unknown practice is an error', () => {
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const get = () => db.select().from(practices).where(eq(practices.id, 1)).get()!.recommended;
		expect(get()).toBe(false);
		setRecommended(db, form({ id: 1, on: 'on' }));
		expect(get()).toBe(true);
		setRecommended(db, form({ id: 1 }));
		expect(get()).toBe(false);
		expect(() => setRecommended(db, form({ id: 999, on: 'on' }))).toThrow(InputError);
	});
});

describe('#22 attach a practice to a goal', () => {
	it('moves the practice with its history; refuses archived ones', async () => {
		const { openDb } = await import('./db.js');
		const { seedIfEmpty } = await import('./seed.js');
		const { attachPractice } = await import('./settings.js');
		const { practices } = await import('./schema.js');
		const { eq } = await import('drizzle-orm');
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const g4 = db.select().from(practices).where(eq(practices.id, 4)).get()!.goalId;
		attachPractice(db, 1, g4);
		expect(db.select().from(practices).where(eq(practices.id, 1)).get()!.goalId).toBe(g4);
		db.update(practices).set({ archivedAt: 'x' }).where(eq(practices.id, 2)).run();
		expect(() => attachPractice(db, 2, g4)).toThrow();
	});
});

describe('#23 a formatted «Зачем»', () => {
	it('keeps a long note document; plain text stays plain', async () => {
		const { openDb } = await import('./db.js');
		const { seedIfEmpty } = await import('./seed.js');
		const { saveGoal } = await import('./settings.js');
		const { goals } = await import('./schema.js');
		const { eq } = await import('drizzle-orm');
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const g = db.select().from(goals).get()!;
		const doc = { type: 'doc', content: Array.from({ length: 20 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `строка ${i}`, marks: [{ type: 'bold' }] }] })) };
		const f = new FormData();
		f.set('id', String(g.id));
		f.set('title', g.title);
		f.set('categoryId', String(g.categoryId));
		f.set('direction', JSON.stringify(doc));
		saveGoal(db, f);
		expect(JSON.parse(db.select().from(goals).where(eq(goals.id, g.id)).get()!.direction).content).toHaveLength(20);
	});
});
