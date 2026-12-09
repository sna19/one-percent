import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { addEntry, archiveCustom, copyMeal, dayData, deleteEntry, quickAdd, saveCustom, saveProfile, setWeight, updateEntry } from '#lib/server/food/diary.js';
import { InputError } from '#lib/server/settings.js';

/**
 * «Питание». GET ?date=&today= — the day: entries, totals, targets, weight, the foods eaten before, the owner's own.
 * POST { action, date, today, … }: 'add' { meal, ref, amount, portion } | 'quick' { meal, kcal, p?, f?, c?, name? } |
 * 'update' { id, amount?, portion?, meal?, kcal? } | 'delete' { id } | 'copy' { from, meal? } | 'weight' { kg } |
 * 'profile' { … } | 'custom' { id?, … } | 'archiveCustom' { id }; answers with the day again (and `id` of what was made).
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());

export function GET({ url }) {
	return json(dayData(getDb(), dayOf(url.searchParams.get('date')), dayOf(url.searchParams.get('today'))));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	const date = dayOf(b.date);
	try {
		let id: number | undefined;
		if (b.action === 'add') id = addEntry(db, { ...b, date });
		else if (b.action === 'quick') id = quickAdd(db, { ...b, date });
		else if (b.action === 'update') updateEntry(db, b.id, b);
		else if (b.action === 'delete') deleteEntry(db, b.id);
		else if (b.action === 'copy') id = copyMeal(db, b.from, date, b.meal ?? undefined);
		else if (b.action === 'weight') setWeight(db, date, b.kg);
		else if (b.action === 'profile') saveProfile(db, b);
		else if (b.action === 'custom') id = saveCustom(db, b);
		else if (b.action === 'archiveCustom') archiveCustom(db, b.id);
		else error(400, 'unknown action');
		return json({ ...dayData(db, date, dayOf(b.today)), id });
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
