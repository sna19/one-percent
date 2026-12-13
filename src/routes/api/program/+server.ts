import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { addLab, deleteLab, programDay, saveHealth } from '#lib/server/program.js';
import { InputError } from '#lib/server/settings.js';

/**
 * Spec 014 «Программа питания». GET ?today= — the program's day: norms and fact, the weight against its milestones,
 * the lab values, the health profile. POST { action, today, … }: 'health' { milestones, medFlags, conditionFlags,
 * nextLabDate } | 'lab' { date, code, value } | 'labDelete' { id }. Answers with the day again.
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());

export function GET({ url }) {
	return json(programDay(getDb(), dayOf(url.searchParams.get('today'))));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	try {
		if (b.action === 'health') saveHealth(db, b);
		else if (b.action === 'lab') addLab(db, b);
		else if (b.action === 'labDelete') deleteLab(db, b.id);
		else error(400, 'unknown action');
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
	return json(programDay(db, dayOf(b.today)));
}
