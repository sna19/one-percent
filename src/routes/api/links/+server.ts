import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { addLinks, createFolder, deleteFolder, deleteLink, editLink, linksData, renameFolder } from '#lib/server/links.js';
import { InputError } from '#lib/server/settings.js';

/**
 * «Ссылки» (2.1.2027). GET — folders and links. POST { action: 'add', text, folderId? } | { action: 'edit', id, title?,
 * url?, folderId? } | { action: 'delete', id } | { action: 'folder', name } | { action: 'rename', id, name } |
 * { action: 'folderDelete', id }; answers with everything again (and `added` for «add», `folder` for a new folder).
 */
export function GET() {
	return json(linksData(getDb()));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	try {
		const extra: Record<string, unknown> = {};
		if (b.action === 'add') extra.added = addLinks(db, b);
		else if (b.action === 'edit') editLink(db, b.id, b);
		else if (b.action === 'delete') deleteLink(db, b.id);
		else if (b.action === 'folder') extra.folder = createFolder(db, b.name);
		else if (b.action === 'rename') renameFolder(db, b.id, b.name);
		else if (b.action === 'folderDelete') deleteFolder(db, b.id);
		else error(400, 'unknown action');
		return json({ ...linksData(db), ...extra });
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
