import { json } from '@sveltejs/kit';
import { addDays, isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { bodyOf, intakeByDay } from '#lib/server/food/diary.js';

/** GET ?today= — the weighings with their trend, the profile, the targets, calories by day for the last 90 days */
export function GET({ url }) {
	const t = url.searchParams.get('today');
	const today = isDateStr(t) ? t : todayStr();
	const db = getDb();
	return json({ ...bodyOf(db, today, today), intake: intakeByDay(db, addDays(today, -90)) });
}
