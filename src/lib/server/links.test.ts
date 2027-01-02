import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { setNote } from './note.js';
import { practices } from './schema.js';
import { addLinks, createFolder, deleteFolder, deleteLink, editLink, linksData, moveOldLinks, parseLinks, renameFolder } from './links.js';

describe('«Ссылки» — a module of its own', () => {
	it('reads the addresses out of what was pasted, with a title from the same line', () => {
		expect(parseLinks('Словарь https://example.org/dict')).toEqual([{ title: 'Словарь', url: 'https://example.org/dict' }]);
		expect(parseLinks('www.example.com')).toEqual([{ title: 'example.com', url: 'https://www.example.com' }]);
		expect(parseLinks('a https://a.example.org b https://b.example.org\nnews.example.net/today')).toEqual([
			{ title: 'a.example.org', url: 'https://a.example.org' },
			{ title: 'b.example.org', url: 'https://b.example.org' },
			{ title: 'news.example.net', url: 'https://news.example.net/today' }
		]);
		expect(parseLinks('просто текст без адреса')).toEqual([]);
		expect(parseLinks('javascript:alert(1)')).toEqual([]);
	});

	it('adds, edits, moves between folders and deletes; a deleted folder leaves its links', () => {
		const { db } = openDb(':memory:');
		expect(() => addLinks(db, { text: 'без ссылки' })).toThrow('нет ссылки');
		const f = createFolder(db, 'Учёба');
		expect(addLinks(db, { text: 'Курс https://course.example.org', folderId: f.id })).toBe(1);
		addLinks(db, { text: 'https://loose.example.org' });
		let d = linksData(db);
		expect(d.folders).toEqual([{ id: f.id, name: 'Учёба' }]);
		const course = d.links.find((l) => l.title === 'Курс')!;
		expect(course.folderId).toBe(f.id);
		editLink(db, course.id, { title: '  ', folderId: null });
		d = linksData(db);
		expect(d.links.find((l) => l.id === course.id)).toMatchObject({ title: 'course.example.org', folderId: null });
		expect(() => editLink(db, course.id, { url: 'javascript:x' })).toThrow('адрес');
		editLink(db, course.id, { folderId: f.id });
		renameFolder(db, f.id, 'Курсы');
		deleteFolder(db, f.id);
		d = linksData(db);
		expect(d.folders).toEqual([]);
		expect(d.links.every((l) => l.folderId === null)).toBe(true);
		deleteLink(db, course.id);
		expect(linksData(db).links.map((l) => l.url)).toEqual(['https://loose.example.org']);
	});

	it('once: the links of practices marked for the old tab become folders of their own, the marks go', () => {
		const { db } = openDb(':memory:');
		seedIfEmpty(db);
		const doc = (href: string, text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }] }] });
		setNote(db, 1, doc('https://lang.example.org', 'Язык'), '2026-11-16T10:00:00Z');
		db.update(practices).set({ inLinks: true }).where(eq(practices.id, 1)).run();
		const title = db.select({ t: practices.title }).from(practices).where(eq(practices.id, 1)).get()!.t;
		moveOldLinks(db);
		moveOldLinks(db);
		const d = linksData(db);
		expect(d.folders.map((f) => f.name)).toEqual([title]);
		expect(d.links).toMatchObject([{ title: 'Язык', url: 'https://lang.example.org', folderId: d.folders[0].id }]);
		expect(db.select().from(practices).where(eq(practices.inLinks, true)).all()).toEqual([]);
	});
});
