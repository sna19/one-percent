import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { planOptions, regenWeek, setPlanned, weekView } from '#lib/server/food/plan.js';
import { setScenario } from '#lib/server/food/scenario.js';
import { InputError } from '#lib/server/settings.js';

/**
 * Spec 015, step 4: the program's week. GET ?date=&today= — the week of the date: its days and the rules it misses;
 * GET ?date=&slot= — every dish that meal may take. POST { action, date, today, … }: 'plan' { slot, code } (pinned;
 * code null unpins) | 'regen' (the planned, unpinned meals from today on, once more) | 'scenario' { kind, place?, slot? }
 * of the date. Answers with the week.
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());

function guard<T>(f: () => T): T {
	try {
		return f();
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}

export function GET({ url }) {
	const today = dayOf(url.searchParams.get('today'));
	const date = dayOf(url.searchParams.get('date') ?? today);
	const slot = url.searchParams.get('slot');
	return guard(() => json(slot ? planOptions(getDb(), date, slot) : weekView(getDb(), date, today)));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	const today = dayOf(b.today);
	const date = dayOf(b.date ?? today);
	return guard(() => {
		if (b.action === 'plan') setPlanned(db, date, b.slot, b.code ?? null);
		else if (b.action === 'regen') regenWeek(db, date, today);
		else if (b.action === 'scenario') setScenario(db, date, b);
		else error(400, 'unknown action');
		return json(weekView(db, date, today));
	});
}
