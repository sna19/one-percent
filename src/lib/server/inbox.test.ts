import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { goals, planItems, practices } from './schema.js';
import { createFolder, deleteFolder, moveItems, updateFolder, closeItem, createItem, setWord, listFolders, dayChoices, editItem, listInbox, openCount, restoreItem, setPinned, setShowOn, toDayNote, toNewGoal, toNewPractice, toPracticeNote, toStep } from './inbox.js';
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

describe('pinned records (2.1.2027)', () => {
	it('pinned and unpinned; updatedAt stays; the pin comes back with the record', () => {
		const { db, add } = setup();
		const a = add('закрепить меня');
		expect(a.pinnedAt).toBeNull();
		setPinned(db, a.id!, true);
		const pinned = listInbox(db).open.find((i) => i.id === a.id)!;
		expect(pinned.pinnedAt).toBeTruthy();
		expect(pinned.updatedAt).toBe(a.updatedAt);
		closeItem(db, a.id!, 'done');
		expect(() => setPinned(db, a.id!, false)).toThrow();
		restoreItem(db, a.id!);
		expect(listInbox(db).open.find((i) => i.id === a.id)!.pinnedAt).toBe(pinned.pinnedAt);
		setPinned(db, a.id!, false);
		expect(listInbox(db).open.find((i) => i.id === a.id)!.pinnedAt).toBeNull();
	});
});

describe('«Память» — the second space of the same engine (29.12.2026)', () => {
	const at = () => new Date().toISOString();
	it('starts with its four folders; spaces do not mix; the tab counts only «Входящие»', () => {
		const { db, add } = setup();
		const mem = listFolders(db, 'memory');
		expect(mem.map((f) => [f.name, f.kind])).toEqual([
			['Вопросы', 'question'],
			['Наставления', 'teaching'],
			['Поведение', 'behavior'],
			['Слова', 'words']
		]);
		expect(listFolders(db)).toEqual([]);
		add('мысль');
		const words = mem.find((f) => f.kind === 'words')!;
		createItem(db, { clientId: 'mem-aaaa-1', text: plainToDoc('штука для консервов'), createdAt: at(), folderId: words.id, lang: 'he', situation: 'talk' });
		expect(listInbox(db).open.map((i) => i.space)).toEqual(['inbox']);
		const m = listInbox(db, new Date(), 'memory');
		expect(m.open[0]).toMatchObject({ space: 'memory', folderId: words.id, lang: 'he', situation: 'talk' });
		expect(openCount(db)).toBe(1);
		// a Shortcut names the kind of the folder, not its id
		const q = createItem(db, { clientId: 'mem-aaaa-2', text: plainToDoc('Почему откладываю?'), createdAt: at(), space: 'memory', kind: 'question' });
		expect(q.folderId).toBe(mem.find((f) => f.kind === 'question')!.id);
	});

	it('a word written makes it found and it stays in the list for good; emptied — back to «найти»', () => {
		const { db } = setup();
		const words = listFolders(db, 'memory').find((f) => f.kind === 'words')!;
		const w = createItem(db, { clientId: 'mem-bbbb-1', text: plainToDoc('открывашка'), createdAt: at(), folderId: words.id, lang: 'he' });
		setWord(db, w.id!, { he: 'פותחן', phrase: 'Подай פותחן' });
		let m = listInbox(db, new Date('2099-01-01'), 'memory');
		expect(m.open).toEqual([]);
		expect(m.history[0]).toMatchObject({ status: 'done', he: 'פותחן', phrase: 'Подай פותחן' });
		// done records of «Память» stay editable
		editItem(db, w.id!, plainToDoc('консервный нож'));
		setWord(db, w.id!, { he: '' });
		m = listInbox(db, new Date(), 'memory');
		expect(m.open[0]).toMatchObject({ status: 'open', he: null });
		expect(() => setWord(db, w.id!, { en: 'x'.repeat(81) })).toThrow();
	});

	it('moves between the spaces with the whole text: open again there; the «Давление» mark stays behind', () => {
		const { db, add } = setup();
		const teach = listFolders(db, 'memory').find((f) => f.kind === 'teaching')!;
		const a = add('Сначала выслушать');
		setShowOn(db, a.id!, 'pressure');
		moveItems(db, [a.id], teach.id);
		expect(listInbox(db).open).toEqual([]);
		const m = listInbox(db, new Date(), 'memory');
		expect(m.open[0]).toMatchObject({ id: a.id, folderId: teach.id, showOn: null, text: plainToDoc('Сначала выслушать') });
		closeItem(db, a.id!, 'done');
		const box = createFolder(db, { name: 'Идеи' });
		moveItems(db, [a.id], box.id);
		expect(listInbox(db).open[0]).toMatchObject({ id: a.id, status: 'open', folderId: box.id, space: 'inbox' });
		// out of any folder, into a named space
		moveItems(db, [a.id], null, 'memory');
		expect(listInbox(db, new Date(), 'memory').open.find((i) => i.id === a.id)).toMatchObject({ folderId: null });
		expect(() => setWord(db, add('мысль').id!, { he: 'x' })).toThrow();
	});
});

describe('the old «Память» moves into the new space at start (29.12.2026)', () => {
	it('records keep their fields; found stays done; kinds go into their folders; the old table is emptied', async () => {
		const { openDb: open } = await import('./db.js');
		const { memoryWords } = await import('./schema.js');
		const { moveMemoryWords } = await import('./memoryMove.js');
		const { db } = open(':memory:');
		// a fresh database already has the four folders; old rows written after it still move
		db.insert(memoryWords).values({ date: '2026-12-20', text: 'штука\nдля консервов', lang: 'he', situation: 'talk', he: 'פותחן', foundAt: '2026-12-21T10:00:00.000Z', kind: 'word' }).run();
		db.insert(memoryWords).values({ date: '2026-12-22', text: JSON.stringify(plainToDoc('Сначала выслушать')), lang: 'ru', kind: 'teaching' }).run();
		moveMemoryWords(db);
		moveMemoryWords(db);
		const m = listInbox(db, new Date('2026-12-29'), 'memory');
		const folders = listFolders(db, 'memory');
		const kindOf = (id: number | null | undefined) => folders.find((f) => f.id === id)?.kind;
		expect(m.history).toHaveLength(1);
		expect(m.history[0]).toMatchObject({ status: 'done', closedAt: '2026-12-21T10:00:00.000Z', he: 'פותחן', lang: 'he', situation: 'talk' });
		expect(kindOf(m.history[0].folderId)).toBe('words');
		expect(m.history[0].text.content).toHaveLength(2);
		expect(m.open).toHaveLength(1);
		expect(kindOf(m.open[0].folderId)).toBe('teaching');
		expect(m.open[0].text).toEqual(plainToDoc('Сначала выслушать'));
		expect(db.select().from(memoryWords).all()).toEqual([]);
		expect(folders).toHaveLength(4);
	});
});
