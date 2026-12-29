import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { addWord, deleteWord, memoryOf, updateWord } from '#lib/server/memory.js';
import { InputError } from '#lib/server/settings.js';

/**
 * «Память». GET ?today= — the words that did not come (to find) and the found ones, the week's count.
 * POST { action, today, … }: 'add' { date, text, lang, situation?, kind? } | 'update' { id, text?, kind?, lang?,
 * situation?, he?, en?, ru?, phrase?, done? } — `text` is plain text or a note document | 'delete' { id }. Answers with the screen again (and `id` of what was made).
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());

export function GET({ url }) {
	return json(memoryOf(getDb(), dayOf(url.searchParams.get('today'))));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	let id: number | undefined;
	try {
		if (b.action === 'add') id = addWord(db, b);
		else if (b.action === 'update') updateWord(db, b.id, b);
		else if (b.action === 'delete') deleteWord(db, b.id);
		else error(400, 'unknown action');
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
	return json({ ...memoryOf(db, dayOf(b.today)), id });
}
