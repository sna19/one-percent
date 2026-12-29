import { and, eq } from 'drizzle-orm';
import { KIND_FOLDER, MEMORY_FOLDERS } from '../memory.js';
import { richDoc } from '../note.js';
import type { Db } from './db.js';
import { inboxFolders, inboxItems, memoryWords } from './schema.js';

/**
 * 29.12.2026 (owner chose «один движок» and «стать папками»): «Память» is a space of the inbox's engine. At start its
 * first folders are made from what were its kinds (Слова, Наставления, Вопросы, Поведение) — once, while the space has
 * neither folders nor records — and the records of the old `memory_words` move into them with every field; a word
 * found or a record marked «проработано» stays done. The old rows are removed in the same transaction.
 */
export function moveMemoryWords(db: Db) {
	const old = db.select().from(memoryWords).all();
	const anyFolder = db.select({ id: inboxFolders.id }).from(inboxFolders).where(eq(inboxFolders.space, 'memory')).get();
	const anyItem = db.select({ id: inboxItems.id }).from(inboxItems).where(eq(inboxItems.space, 'memory')).get();
	if (!old.length && (anyFolder || anyItem)) return;
	db.transaction((tx) => {
		const at = new Date().toISOString();
		const folderOf = (kind: string) => {
			const have = tx.select({ id: inboxFolders.id }).from(inboxFolders).where(and(eq(inboxFolders.space, 'memory'), eq(inboxFolders.kind, kind))).get();
			if (have) return have.id;
			const f = MEMORY_FOLDERS.find((x) => x.kind === kind)!;
			return tx
				.insert(inboxFolders)
				.values({ name: f.name, imageKind: 'emoji', imageValue: f.emoji, color: f.color, space: 'memory', kind: f.kind, createdAt: at, updatedAt: at })
				.returning({ id: inboxFolders.id })
				.get().id;
		};
		if (!anyFolder) for (const f of MEMORY_FOLDERS) folderOf(f.kind);
		for (const w of old) {
			const doc = richDoc(w.text) ?? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '—' }] }] };
			const created = w.createdAt || `${w.date}T12:00:00.000Z`;
			tx.insert(inboxItems)
				.values({
					clientId: `memory-word-${w.id}`,
					text: JSON.stringify(doc),
					createdAt: created,
					updatedAt: created,
					status: w.foundAt ? 'done' : 'open',
					closedAt: w.foundAt,
					folderId: folderOf(KIND_FOLDER[w.kind] ?? 'words'),
					space: 'memory',
					lang: w.lang,
					situation: w.situation,
					he: w.he,
					en: w.en,
					ru: w.ru,
					phrase: w.phrase
				})
				.onConflictDoNothing()
				.run();
		}
		if (old.length) tx.delete(memoryWords).run();
	});
}
