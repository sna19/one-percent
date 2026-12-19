import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { goals, planItems, practices } from './schema.js';
import { createFolder, deleteFolder, moveItems, updateFolder, closeItem, createItem, dayChoices, editItem, listInbox, openCount, restoreItem, setShowOn, toDayNote, toNewGoal, toNewPractice, toPracticeNote, toStep } from './inbox.js';
import { goalSteps } from './steps.js';
import { plainToDoc, sortFolders, sortItems } from '../inbox.js';
import { applySource } from './plan.js';
import { checklistStats } from '../note.js';

function setup() {
	const { db } = openDb(':memory:');
	seedIfEmpty(db);
	let n = 0;
	const add = (text: string) => createItem(db, { clientId: `client-${++n}-xxxx`, text: plainToDoc(text), createdAt: new Date().toISOString() });
	return { db, add };
}

describe('inbox (Spec 008)', () => {
	it('a write is idempotent by clientId and lists newest first', () => {
		const { db, add } = setup();
		const a = add('первая');
		createItem(db, { clientId: a.clientId, text: plainToDoc('первая'), createdAt: a.createdAt });
		add('вторая');
		expect(openCount(db)).toBe(2);
		expect(() => add('   ')).toThrow();
	});

	it('done, delete, history and restore', () => {
		const { db, add } = setup();
		const a = add('сделать звонок');
		const b = add('мусор');
		closeItem(db, a.id!, 'done');
		closeItem(db, b.id!, 'deleted');
		const l = listInbox(db);
		expect(l.open).toHaveLength(0);
		expect(l.history.map((h) => h.status).sort()).toEqual(['deleted', 'done']);
		restoreItem(db, a.id!);
		expect(listInbox(db).open.map((o) => o.id)).toEqual([a.id]);
		// history older than 30 days is not shown
		expect(listInbox(db, new Date(Date.now() + 31 * 86_400_000)).history).toHaveLength(0);
		expect(() => closeItem(db, b.id!, 'done')).toThrow();
	});

	it('edit before sorting', () => {
		const { db, add } = setup();
		const a = add('опечтка');
		editItem(db, a.id!, plainToDoc('опечатка'));
		expect(listInbox(db).open[0].text.content?.[0].content?.[0].text).toBe('опечатка');
	});

	it('into the practice note as a checklist item', () => {
		const { db, add } = setup();
		toPracticeNote(db, add('слово дня: allora').id!, 1);
		toPracticeNote(db, add('ещё слово').id!, 1);
		const p = db.select().from(practices).where(eq(practices.id, 1)).get()!;
		expect(checklistStats(JSON.parse(p.note!))).toEqual({ total: 2, checked: 0 });
		expect(listInbox(db).history[0].target).toContain('Заметка «Всегда»');
	});

	it('into a day note; offers to plan the day first', () => {
		const { db, add } = setup();
		const T = '2026-11-16';
		applySource(db, '2026-11-15', T, 'empty');
		const a = add('купить базилик');
		expect(() => toDayNote(db, a.id!, 2, '2026-11-17', T, false)).toThrow('not_planned');
		toDayNote(db, a.id!, 2, '2026-11-17', T, true);
		const pi = db.select().from(planItems).where(eq(planItems.practiceId, 2)).get()!;
		expect(pi.date).toBe('2026-11-17');
		expect(checklistStats(JSON.parse(pi.note!)).total).toBe(1);
		// a past day cannot be added to the plan
		expect(() => toDayNote(db, add('x').id!, 3, '2026-11-15', T, true)).toThrow();
	});

	it('new practice and new goal: title is the first paragraph', () => {
		const { db, add } = setup();
		const pid = toNewPractice(db, add('Скетчинг\nпо 10 минут утром').id!, 1);
		const p = db.select().from(practices).where(eq(practices.id, pid)).get()!;
		expect(p.title).toBe('Скетчинг');
		expect(JSON.parse(p.note!).content[0].content[0].text).toBe('по 10 минут утром');
		const gid = toNewGoal(db, add('\nГитара\nхочу играть у костра').id!, 1);
		const g = db.select().from(goals).where(eq(goals.id, gid)).get()!;
		expect([g.title, g.direction]).toEqual(['Гитара', 'хочу играть у костра']);
	});

	it('day choices run to the end of the last planned week, at least next week', () => {
		const { db } = setup();
		const d = dayChoices(db, '2026-11-17');
		expect(d[0]).toBe('2026-11-17');
		expect(d[d.length - 1]).toBe('2026-11-28');
	});

	it('#28: into a goal step — title from the first line, the rest is its note', () => {
		const { db, add } = setup();
		const g = db.select().from(goals).get()!;
		toStep(db, add('Настроить пианино\nпозвонить настройщику').id!, g.id);
		const st = goalSteps(db, g.id).open[0];
		expect(st.title).toBe('Настроить пианино');
		expect(JSON.stringify(st.note)).toContain('настройщику');
		expect(listInbox(db).history[0].target).toBe(`Дело: ${g.title}`);
	});
});

describe('inbox folders (30.11.2026)', () => {
	it('made, renamed with a picture and a colour, removed — the items stay without a folder', () => {
		const { db, add } = setup();
		const f = createFolder(db, { name: '  Инвестиции  ' });
		expect(f).toMatchObject({ name: 'Инвестиции', imageKind: 'text', color: 'slate' });
		expect(() => createFolder(db, { name: ' ' })).toThrow();
		updateFolder(db, f.id, { name: 'Деньги', imageKind: 'emoji', imageValue: '💰', color: 'green' });
		expect(listInbox(db).folders).toMatchObject([{ id: f.id, name: 'Деньги', imageKind: 'emoji', imageValue: '💰', color: 'green' }]);
		expect(() => updateFolder(db, f.id, { color: 'red' })).toThrow();
		expect(() => updateFolder(db, f.id, { imageKind: 'icon', imageValue: 'no-such-icon' })).toThrow();
		const a = add('мысль');
		const before = listInbox(db).open[0].updatedAt;
		expect(moveItems(db, [a.id], f.id)).toBe(1);
		// moving is not a change of the thought
		expect(listInbox(db).open[0]).toMatchObject({ folderId: f.id, updatedAt: before });
		expect(() => moveItems(db, [a.id], 999)).toThrow();
		deleteFolder(db, f.id);
		expect(listInbox(db)).toMatchObject({ folders: [], open: [{ folderId: null }] });
	});

	it('a thought is written straight into a folder; into a deleted one — without a folder', () => {
		const { db } = setup();
		const f = createFolder(db, { name: 'Идеи' });
		const w = (id: string, folderId: unknown) => createItem(db, { clientId: id, text: plainToDoc('x'), createdAt: new Date().toISOString(), folderId });
		expect(w('client-a-xxxx', f.id).folderId).toBe(f.id);
		expect(w('client-b-xxxx', 999).folderId).toBeNull();
		expect(w('client-c-xxxx', undefined).folderId).toBeNull();
		expect(moveItems(db, [], f.id)).toBe(0);
	});

	it('order: newest, changed, by name — items and folders alike', () => {
		const at = (d: number) => `2026-11-${String(d).padStart(2, '0')}T10:00:00.000Z`;
		const item = (id: number, text: string, created: number, updated: number, folderId: number | null = null) => ({ id, clientId: `c${id}`, text: plainToDoc(text), createdAt: at(created), updatedAt: at(updated), status: 'open' as const, closedAt: null, target: null, folderId });
		const items = [item(1, 'Яблоко', 1, 9, 10), item(2, 'арбуз', 3, 3, 11), item(3, 'Банан 10', 2, 5), item(4, 'банан 9', 4, 4)];
		expect(sortItems(items, 'created').map((i) => i.id)).toEqual([4, 2, 3, 1]);
		expect(sortItems(items, 'updated').map((i) => i.id)).toEqual([1, 3, 4, 2]);
		expect(sortItems(items, 'name').map((i) => i.id)).toEqual([2, 4, 3, 1]);
		const folder = (id: number, name: string, d: number) => ({ id, name, imageKind: 'text' as const, imageValue: '', color: 'slate', createdAt: at(d), updatedAt: at(d) });
		const folders = [folder(10, 'Работа', 2), folder(11, 'Дом', 6)];
		expect(sortFolders(folders, items, 'name').map((f) => f.id)).toEqual([11, 10]);
		expect(sortFolders(folders, items, 'created').map((f) => f.id)).toEqual([11, 10]);
		// the newest change inside: «Работа» has an item changed on the 9th
		expect(sortFolders(folders, items, 'updated').map((f) => f.id)).toEqual([10, 11]);
	});
});


describe('inbox items shown on «Давление» (19.12.2026)', () => {
	it('written marked, marked and unmarked later; updatedAt stays; unknown screens refused', () => {
		const { db, add } = setup();
		const a = add('гипотеза: соль вечером поднимает утреннее');
		expect(a.showOn).toBeNull();
		const b = createItem(db, { clientId: 'client-pinned-xxxx', text: plainToDoc('напоминание'), createdAt: new Date().toISOString(), showOn: 'pressure' });
		expect(b.showOn).toBe('pressure');
		expect(() => createItem(db, { clientId: 'client-bad-xxxxx', text: plainToDoc('x'), createdAt: new Date().toISOString(), showOn: 'mars' })).toThrow();

		setShowOn(db, a.id!, 'pressure');
		let open = listInbox(db).open;
		expect(open.filter((i) => i.showOn === 'pressure').map((i) => i.id).sort()).toEqual([a.id, b.id].sort());
		expect(open.find((i) => i.id === a.id)!.updatedAt).toBe(a.updatedAt);

		setShowOn(db, b.id!, null);
		open = listInbox(db).open;
		expect(open.filter((i) => i.showOn === 'pressure').map((i) => i.id)).toEqual([a.id]);
		expect(() => setShowOn(db, a.id!, 'mars')).toThrow();

		// sorted or closed — off the open list, so off «Давление» too
		closeItem(db, a.id!, 'done');
		expect(listInbox(db).open.filter((i) => i.showOn === 'pressure')).toHaveLength(0);
		expect(() => setShowOn(db, a.id!, null)).toThrow();
	});
});
