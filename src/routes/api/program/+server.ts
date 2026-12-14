import { error, json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { addLab, deleteLab, programDay, saveHealth } from '#lib/server/program.js';
import { ateOther, eatPlanned, planDay, swapOptions, undoMeal } from '#lib/server/food/plan.js';
import { setScenario } from '#lib/server/food/scenario.js';
import { InputError } from '#lib/server/settings.js';

/**
 * Spec 014 «Программа питания». GET ?today= — the program's day: the plan of the day, norms and fact, the weight
 * against its milestones, the lab values, the health profile; GET ?today=&swaps=<slot> — the alternatives of a meal;
 * GET ?today=&plan=1 — only the plan of the day («Следующий приём» on «Сегодня»).
 * POST { action, today, … }: 'health' { milestones, medFlags, conditionFlags, nextLabDate } | 'lab' { date, code,
 * value } | 'labDelete' { id } | 'eat' { slot, code? } («Съел по плану», or an alternative) | 'other' { slot } («Съел
 * другое») | 'undo' { slot } (back to the plan) | 'scenario' { kind, place?, slot? } («Выход», «Ночная смена»; kind
 * null — off). Answers with the day again.
 */
const dayOf = (v: unknown) => (isDateStr(v) ? v : todayStr());

export function GET({ url }) {
	const today = dayOf(url.searchParams.get('today'));
	const swaps = url.searchParams.get('swaps');
	try {
		if (swaps) return json(swapOptions(getDb(), today, swaps));
		if (url.searchParams.get('plan')) return json(planDay(getDb(), today));
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
	return json(programDay(getDb(), today));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	const today = dayOf(b.today);
	try {
		if (b.action === 'health') saveHealth(db, b);
		else if (b.action === 'lab') addLab(db, b);
		else if (b.action === 'labDelete') deleteLab(db, b.id);
		else if (b.action === 'eat') eatPlanned(db, today, b.slot, b.code);
		else if (b.action === 'other') ateOther(db, today, b.slot);
		else if (b.action === 'undo') undoMeal(db, today, b.slot);
		else if (b.action === 'scenario') setScenario(db, today, b);
		else error(400, 'unknown action');
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
	return json(programDay(db, today));
}
