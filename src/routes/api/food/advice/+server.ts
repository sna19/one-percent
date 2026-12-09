import { json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { ADVICE_GOALS, type AdviceGoal } from '#lib/food.js';
import { getDb } from '#lib/server/db.js';
import { adviceFor } from '#lib/server/food/diary.js';

/** «Что съесть»: GET ?date=&today=&hour=&goal=now|fiber|protein|k|sweet&limit= — ideas for what the day lacks */
export function GET({ url }) {
	const q = (k: string) => url.searchParams.get(k);
	const today = isDateStr(q('today')) ? (q('today') as string) : todayStr();
	const date = isDateStr(q('date')) ? (q('date') as string) : today;
	const h = Number(q('hour'));
	const hour = Number.isInteger(h) && h >= 0 && h < 24 ? h : new Date().getHours();
	const goal = (ADVICE_GOALS.some((g) => g.key === q('goal')) ? q('goal') : 'now') as AdviceGoal;
	const limit = Math.min(20, Math.max(1, Number(q('limit')) || 12));
	return json(adviceFor(getDb(), date, today, hour, goal, limit));
}
