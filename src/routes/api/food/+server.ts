import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { addEntry, archiveCustom, copyMeal, dayData, deleteEntry, quickAdd, saveCustom, saveProfile, setFavorite, setWeight, updateEntry } from '#lib/server/food/diary.js';
import { adviceSkipped, adviceTaken } from '#lib/server/food/advice.js';
import { InputError } from '#lib/server/settings.js';

/**
 * «Питание». GET ?date=&today= — the day: entries, totals, targets, weight, the foods eaten before, the owner's own.
 * POST { action, date, today, … }: 'add' { meal, ref, amount, portion } | 'quick' { meal, kcal, p?, f?, c?, name? } |
 * 'update' { id, amount?, portion?, meal?, kcal? } | 'delete' { id } | 'copy' { from, meal? } | 'weight' { kg } |
 * 'profile' { … } | 'custom' { id?, … } | 'archiveCustom' { id } | 'adviceSkip' { ref } («не сейчас»); 'add' with
 * `advice: true` — taken from «Что съесть»; 'favorite' { ref, on } — a food starred or not. `hour` (GET and POST) — the phone's hour: today gets its advice.
 * Answers with the day again (and `id` of what was made).
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());
/** the phone's hour, for «Что съесть сейчас» */
const hourOf = (v: unknown) => {
	const h = Number(v);
	return v !== null && v !== undefined && v !== '' && Number.isInteger(h) && h >= 0 && h < 24 ? h : null;
};

export function GET({ url }) {
	return json(dayData(getDb(), dayOf(url.searchParams.get('date')), dayOf(url.searchParams.get('today')), hourOf(url.searchParams.get('hour'))));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	const date = dayOf(b.date);
	try {
		let id: number | undefined;
		if (b.action === 'add') {
			id = addEntry(db, { ...b, date });
			// written from «Что съесть»: the advice learns it was good
			if (b.advice === true) adviceTaken(db, b.ref, b.goal);
		} else if (b.action === 'adviceSkip') {
			if (typeof b.ref !== 'string') error(400, 'expected ref');
			adviceSkipped(db, b.ref, dayOf(b.today));
		}
		else if (b.action === 'quick') id = quickAdd(db, { ...b, date });
		else if (b.action === 'update') updateEntry(db, b.id, b);
		else if (b.action === 'delete') deleteEntry(db, b.id);
		else if (b.action === 'copy') id = copyMeal(db, b.from, date, b.meal ?? undefined);
		else if (b.action === 'weight') setWeight(db, date, b.kg);
		else if (b.action === 'profile') saveProfile(db, b);
		else if (b.action === 'custom') id = saveCustom(db, b);
		else if (b.action === 'archiveCustom') archiveCustom(db, b.id);
		else if (b.action === 'favorite') setFavorite(db, b.ref, b.on);
		else error(400, 'unknown action');
		return json({ ...dayData(db, date, dayOf(b.today), hourOf(b.hour)), id });
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
