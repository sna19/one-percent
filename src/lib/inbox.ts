import type { NoteDoc, NoteNode } from './note.js';

/** Spec 008 — «Входящие»: shared between the screen and the server. */

export type InboxStatus = 'open' | 'done' | 'processed' | 'deleted';

/** 19.12.2026 — a screen an inbox item may also be shown on, at its top: «Давление» (reminders, hypotheses) */
export const SHOW_PLACES = ['pressure'] as const;
export type ShowPlace = (typeof SHOW_PLACES)[number];

/**
 * 29.12.2026 (owner): «входящие и память очень похожи» — one engine, two spaces: «Входящие» (thoughts to sort) and
 * «Память» (what to remember and practise: lost words, teachings, questions, behaviour). A record and a folder are in
 * one of them; a record moves between them with its whole text.
 */
export type Space = 'inbox' | 'memory';
export const isSpace = (v: unknown): v is Space => v === 'inbox' || v === 'memory';
/** the word's fields of a record in «Память» */
export interface WordFields {
	lang?: 'he' | 'en' | 'ru' | null;
	situation?: 'meeting' | 'talk' | 'reading' | 'writing' | null;
	he?: string | null;
	en?: string | null;
	ru?: string | null;
	phrase?: string | null;
}

export interface InboxItemView extends WordFields {
	id: number | null;
	/** made on the device; the server keeps it, so a replayed offline write is not duplicated */
	clientId: string;
	text: NoteDoc;
	createdAt: string;
	updatedAt: string;
	status: InboxStatus;
	closedAt: string | null;
	target: string | null;
	/** the folder it lies in; null or absent — without one */
	folderId?: number | null;
	/** also shown at the top of this screen; null or absent — only here */
	showOn?: ShowPlace | null;
	/** 2.1.2027: pinned — on top of the feed, under «Закреплённые»; when it was pinned */
	pinnedAt?: string | null;
	/** only on the device: written offline, not on the server yet */
	pending?: boolean;
	/** absent — «Входящие» */
	space?: Space;
}

/** a found word: in the language it did not come in first, then the others */
export function wordOf(i: WordFields): string | null {
	const order = (['he', 'en', 'ru'] as const).slice().sort((a, b) => Number(b === i.lang) - Number(a === i.lang));
	for (const k of order) if (i[k]?.trim()) return i[k]!.trim();
	return null;
}
export const hasWord = (i: WordFields) => !!(i.he?.trim() || i.en?.trim() || i.ru?.trim());

export interface InboxFolderView {
	id: number;
	name: string;
	imageKind: 'icon' | 'emoji' | 'text';
	imageValue: string;
	color: string;
	createdAt: string;
	updatedAt: string;
	space?: Space;
	/** «Память»: words — its records have the word's fields; teaching, question, behavior — what it was made for */
	kind?: string | null;
}

export type InboxSort = 'created' | 'updated' | 'name';
export const INBOX_SORTS: [InboxSort, string][] = [
	['created', 'Новые'],
	['updated', 'Изменённые'],
	['name', 'По имени']
];

/** The first non-empty line of an item — what its row shows and what «по имени» sorts by */
export function firstLineOf(i: InboxItemView): string {
	return docToPlain(i.text).split('\n').find((l) => l.trim())?.trim() ?? '';
}

const byName = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });

/** Items in the chosen order: newest written, newest changed, or by the first line */
export function sortItems(items: InboxItemView[], sort: InboxSort): InboxItemView[] {
	const a = [...items];
	if (sort === 'name') return a.sort((x, y) => byName.compare(firstLineOf(x), firstLineOf(y)) || y.createdAt.localeCompare(x.createdAt));
	const k = sort === 'updated' ? 'updatedAt' : 'createdAt';
	return a.sort((x, y) => y[k].localeCompare(x[k]) || y.createdAt.localeCompare(x.createdAt));
}

/**
 * Folders in the same order: by name; by when they were made; or by the last change inside — the folder's own
 * or its newest item's.
 */
export function sortFolders(folders: InboxFolderView[], items: InboxItemView[], sort: InboxSort): InboxFolderView[] {
	const a = [...folders];
	if (sort === 'name') return a.sort((x, y) => byName.compare(x.name, y.name));
	if (sort === 'created') return a.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
	const last = new Map<number, string>();
	for (const f of folders) last.set(f.id, f.updatedAt);
	for (const i of items) if (i.folderId && last.has(i.folderId) && i.updatedAt > last.get(i.folderId)!) last.set(i.folderId, i.updatedAt);
	return a.sort((x, y) => last.get(y.id)!.localeCompare(last.get(x.id)!));
}

/** History keeps closed and sorted items for 30 days. */
/* #29: the history's term and the age mark are registry settings («inbox.history_days», «stale_days») */
/** An open item older than this gets a quiet «2 нед» label. */


/** The quick capture field is plain text: each line becomes a paragraph of a note document. */
export function plainToDoc(s: string): NoteDoc {
	const lines = s.replace(/\r\n?/g, '\n').trim().split('\n');
	return {
		type: 'doc',
		content: lines.map((l) => (l.trim() ? { type: 'paragraph', content: [{ type: 'text', text: l.trimEnd() }] } : { type: 'paragraph' }))
	};
}

function textOf(n: NoteNode): string {
	if (n.type === 'text') return n.text ?? '';
	if (n.type === 'hardBreak') return '\n';
	return (n.content ?? []).map(textOf).join('');
}

/** Paragraph-level blocks of a document as plain lines (lists flattened). */
function lines(doc: NoteDoc): string[] {
	const out: string[] = [];
	const walk = (nodes: NoteNode[] | undefined) => {
		for (const n of nodes ?? []) {
			if (n.type === 'paragraph' || n.type === 'heading') out.push(textOf(n));
			else walk(n.content);
		}
	};
	walk(doc.content);
	return out;
}

export function docToPlain(doc: NoteDoc): string {
	return lines(doc).join('\n').trim();
}

/** The first non-empty paragraph — the title of a new practice or goal — and the rest. */
export function splitTitle(doc: NoteDoc): { title: string; rest: string } {
	const ls = lines(doc).map((l) => l.trim());
	const i = ls.findIndex(Boolean);
	if (i < 0) return { title: '', rest: '' };
	return { title: ls[i], rest: ls.slice(i + 1).join('\n').trim() };
}

/**
 * The same split with the formatting kept (30.11.2026: «Подробно» is a formatted note): the thought is the first
 * non-empty paragraph as plain text, the rest — the blocks after it as a document of their own, null when empty.
 * A document that starts with a list has no thought line: all of it is the rest.
 */
export function splitDoc(doc: NoteDoc): { title: string; rest: NoteDoc | null } {
	const nodes = doc.content ?? [];
	const i = nodes.findIndex((n) => textOf(n).trim() || (n.type !== 'paragraph' && n.type !== 'heading'));
	if (i < 0) return { title: '', rest: null };
	const first = nodes[i];
	const head = first.type === 'paragraph' || first.type === 'heading';
	const rest = trimBlocks(nodes.slice(head ? i + 1 : i));
	return { title: head ? textOf(first).replace(/\s+/g, ' ').trim() : '', rest: rest.length ? { type: 'doc', content: rest } : null };
}

/** The thought and its details back as one document */
export function joinDoc(title: string, rest: NoteDoc | null): NoteDoc {
	const head: NoteNode[] = title.trim() ? [{ type: 'paragraph', content: [{ type: 'text', text: title.trim() }] }] : [];
	return { type: 'doc', content: [...head, ...trimBlocks(rest?.content ?? [])] };
}

const blank = (n: NoteNode) => (n.type === 'paragraph' || n.type === 'heading') && !textOf(n).trim();
/** blocks without the empty paragraphs at both ends */
function trimBlocks(nodes: NoteNode[]): NoteNode[] {
	let a = 0;
	let b = nodes.length;
	while (a < b && blank(nodes[a])) a++;
	while (b > a && blank(nodes[b - 1])) b--;
	return nodes.slice(a, b);
}

/**
 * Appends the item to a note as one checklist item (Spec 008: «пунктом чеклиста»). It joins the checklist
 * at the end of the note, or starts a new one there. Empty paragraphs of the item are dropped.
 */
export function appendTask(note: NoteDoc | null | undefined, item: NoteDoc): NoteDoc {
	// the item's own blocks, formatting kept; a checklist item starts with a paragraph, so a list or a heading
	// in front gets the item's first line before it
	const blocks = (item.content ?? []).filter((n) => !blank(n)).map((n) => (n.type === 'heading' ? { ...n, type: 'paragraph', attrs: undefined } : n));
	const paras: NoteNode[] = blocks.length && blocks[0].type !== 'paragraph' ? [{ type: 'paragraph' }, ...blocks] : blocks;
	const task: NoteNode = { type: 'taskItem', attrs: { checked: false }, content: paras.length ? paras : [{ type: 'paragraph' }] };
	const content = [...(note?.content ?? [])];
	// a note that is a single empty paragraph counts as empty
	while (content.length && content[content.length - 1].type === 'paragraph' && !textOf(content[content.length - 1]).trim()) content.pop();
	const last = content[content.length - 1];
	if (last?.type === 'taskList') content[content.length - 1] = { ...last, content: [...(last.content ?? []), task] };
	else content.push({ type: 'taskList', content: [task] });
	return { type: 'doc', content };
}

/** Whole days between two ISO times (b later). */
export const ageDays = (fromIso: string, now: Date) => Math.floor((now.getTime() - Date.parse(fromIso)) / 86_400_000);

/** 2.1.2027: the pinned first (the last pinned on top), then the rest in the order given */
export function pinnedFirst<T extends { pinnedAt?: string | null }>(items: T[]): T[] {
	const pinned = items.filter((i) => i.pinnedAt).sort((a, b) => b.pinnedAt!.localeCompare(a.pinnedAt!));
	return [...pinned, ...items.filter((i) => !i.pinnedAt)];
}
