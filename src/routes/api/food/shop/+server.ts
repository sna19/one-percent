import { json } from '@sveltejs/kit';
import { isDateStr, todayStr } from '#lib/dates.js';
import { getDb } from '#lib/server/db.js';
import { shopPlan } from '#lib/server/food/shop.js';

/** «Купить»: GET ?today= — the shopping list of his own food, by the supermarket's sections */
export function GET({ url }) {
	const t = url.searchParams.get('today');
	return json(shopPlan(getDb(), isDateStr(t) ? t : todayStr()));
}
