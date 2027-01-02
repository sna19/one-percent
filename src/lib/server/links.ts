import { asc, eq } from 'drizzle-orm';
import { noteLinks, safeHref, type NoteDoc } from '../note.js';
import type { Db } from './db.js';
import { linkFolders, links, practices } from './schema.js';
import { InputError } from './settings.js';

/**
 * «Ссылки», 2.1.2027 (owner): «Всего-то: добавить, убрать, создать папку, перенести между папками. Всё… Это не цель…
 * Это модуль, отдельный, как с иконкой, так и функционально». Folders and links of their own — nothing read from
 * practices or goals any more. A folder deleted leaves its links without a folder; nothing else is kept.
 */
export interface LinkFolderView {
	id: number;
	name: string;
}
export interface LinkView {
	id: number;
	folderId: number | null;
	title: string;
	url: string;
}
export interface LinksData {
	folders: LinkFolderView[];
	links: LinkView[];
}

const byName = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });
const TITLE_MAX = 200;
const NAME_MAX = 60;

export function linksData(db: Db): LinksData {
	const folders = db.select({ id: linkFolders.id, name: linkFolders.name }).from(linkFolders).all();
	const list = db.select({ id: links.id, folderId: links.folderId, title: links.title, url: links.url }).from(links).orderBy(asc(links.id)).all();
	return {
		folders: folders.sort((a, b) => byName.compare(a.name, b.name)),
		links: list.sort((a, b) => byName.compare(a.title, b.title))
	};
}

/** the site's name for a link without a title: «hbr.org», the address of an e-mail */
export function domainOf(url: string): string {
	if (url.startsWith('mailto:')) return url.slice(7);
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

/** a word that is an address: «https://…», «www.…», «site.org/…», «name@mail.org» */
const looksLikeUrl = (w: string) =>
	/^(https?:\/\/|mailto:|www\.)/i.test(w) || /^[\p{L}\d-]+(\.[\p{L}\d-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/iu.test(w) || /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(w);

/**
 * What was pasted: every address in it becomes a link. A line with one address and other words — those words are its
 * title («Словарь https://…»); otherwise the title is the site's name.
 */
export function parseLinks(text: string): { title: string; url: string }[] {
	const out: { title: string; url: string }[] = [];
	for (const line of text.split(/\r?\n/)) {
		const words = line.trim().split(/\s+/).filter(Boolean);
		const found = words.map((w) => w.replace(/^[<(«"']+|[>)»"'.,;!?]+$/g, '')).filter(looksLikeUrl);
		const urls = found.map((w) => safeHref(w)).filter((u): u is string => !!u);
		if (!urls.length) continue;
		const rest = words.filter((w) => !looksLikeUrl(w.replace(/^[<(«"']+|[>)»"'.,;!?]+$/g, ''))).join(' ').replace(/[\s:—–-]+$/, '').trim();
		for (const url of urls) out.push({ url, title: (urls.length === 1 && rest ? rest : domainOf(url)).slice(0, TITLE_MAX) });
	}
	return out;
}

function folderIdOrNull(db: Db, v: unknown): number | null {
	if (v === null || v === undefined) return null;
	if (!Number.isInteger(v)) throw new InputError('Неверная папка');
	const f = db.select({ id: linkFolders.id }).from(linkFolders).where(eq(linkFolders.id, v as number)).get();
	if (!f) throw new InputError('Папка не найдена');
	return f.id;
}

/** «Добавить»: the pasted text into a folder (or none); how many links were added */
export function addLinks(db: Db, b: { text?: unknown; folderId?: unknown }): number {
	if (typeof b.text !== 'string' || b.text.length > 20_000) throw new InputError('Ожидается текст со ссылкой');
	const found = parseLinks(b.text);
	if (!found.length) throw new InputError('Здесь нет ссылки — вставьте адрес сайта');
	const folderId = folderIdOrNull(db, b.folderId);
	const at = new Date().toISOString();
	db.transaction((tx) => {
		for (const l of found) tx.insert(links).values({ ...l, folderId, createdAt: at }).run();
	});
	return found.length;
}

/** the sheet of a link: its title, address and folder */
export function editLink(db: Db, id: unknown, b: { title?: unknown; url?: unknown; folderId?: unknown }) {
	if (!Number.isInteger(id)) throw new InputError('Неверная ссылка');
	const row = db.select().from(links).where(eq(links.id, id as number)).get();
	if (!row) throw new InputError('Ссылка не найдена');
	const set: Partial<typeof links.$inferInsert> = {};
	if (b.url !== undefined) {
		const url = safeHref(b.url);
		if (!url) throw new InputError('Неверный адрес');
		set.url = url;
	}
	if (b.title !== undefined) {
		if (typeof b.title !== 'string') throw new InputError('Неверное название');
		set.title = (b.title.trim() || domainOf(set.url ?? row.url)).slice(0, TITLE_MAX);
	}
	if (b.folderId !== undefined) set.folderId = folderIdOrNull(db, b.folderId);
	if (Object.keys(set).length) db.update(links).set(set).where(eq(links.id, row.id)).run();
}

export function deleteLink(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверная ссылка');
	db.delete(links).where(eq(links.id, id as number)).run();
}

function nameOf(v: unknown): string {
	const name = typeof v === 'string' ? v.trim() : '';
	if (!name) throw new InputError('Назовите папку');
	return name.slice(0, NAME_MAX);
}

export function createFolder(db: Db, name: unknown): LinkFolderView {
	return db.insert(linkFolders).values({ name: nameOf(name), createdAt: new Date().toISOString() }).returning({ id: linkFolders.id, name: linkFolders.name }).get();
}

export function renameFolder(db: Db, id: unknown, name: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверная папка');
	db.update(linkFolders).set({ name: nameOf(name) }).where(eq(linkFolders.id, id as number)).run();
}

/** a folder deleted: its links stay, without a folder */
export function deleteFolder(db: Db, id: unknown) {
	if (!Number.isInteger(id)) throw new InputError('Неверная папка');
	db.transaction((tx) => {
		tx.update(links).set({ folderId: null }).where(eq(links.folderId, id as number)).run();
		tx.delete(linkFolders).where(eq(linkFolders.id, id as number)).run();
	});
}

/**
 * Once, at start: the links the tab used to read from practices marked with the link icon become links of their own —
 * a folder per practice, named after it — and the marks are taken off, so it never runs twice.
 */
export function moveOldLinks(db: Db) {
	const marked = db
		.select({ id: practices.id, title: practices.title, note: practices.note })
		.from(practices)
		.where(eq(practices.inLinks, true))
		.orderBy(asc(practices.linksOrder), asc(practices.id))
		.all();
	if (!marked.length) return;
	db.transaction((tx) => {
		const at = new Date().toISOString();
		for (const p of marked) {
			let doc: NoteDoc | null = null;
			try {
				doc = p.note ? (JSON.parse(p.note) as NoteDoc) : null;
			} catch {
				doc = null;
			}
			const found = noteLinks(doc);
			if (found.length) {
				const name = p.title.trim().slice(0, NAME_MAX) || 'Ссылки';
				const have = tx.select({ id: linkFolders.id }).from(linkFolders).where(eq(linkFolders.name, name)).get();
				const folderId = have?.id ?? tx.insert(linkFolders).values({ name, createdAt: at }).returning({ id: linkFolders.id }).get().id;
				for (const l of found) tx.insert(links).values({ folderId, title: l.text.slice(0, TITLE_MAX), url: l.href, createdAt: at }).run();
			}
			tx.update(practices).set({ inLinks: false }).where(eq(practices.id, p.id)).run();
		}
	});
}
