import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { InputError } from '#lib/server/settings.js';
import { isDateStr } from '#lib/dates.js';
import { isStatsPeriod } from '#lib/skillStats.js';
import { loadSkillStats } from '#lib/server/skillStats.js';

/** 11.12.2026 — GET ?tab=<id | 0 | all>&period=month|quarter|half|year&today=YYYY-MM-DD → the tab's statistics. */
export function GET({ url }) {
	const t = url.searchParams.get('tab') ?? 'all';
	const tab = t === 'all' ? 'all' : Number.isInteger(Number(t)) ? Number(t) : error(400, 'tab: id, 0 or all');
	const period = url.searchParams.get('period') ?? 'quarter';
	if (!isStatsPeriod(period)) error(400, 'period: month, quarter, half or year');
	const today = url.searchParams.get('today');
	if (!isDateStr(today)) error(400, 'today: YYYY-MM-DD');
	try {
		return json(loadSkillStats(getDb(), tab, period, today));
	} catch (e) {
		if (e instanceof InputError) error(404, e.message);
		throw e;
	}
}
