import { json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { everydayFoods, searchFoods } from '#lib/server/food/diary.js';

/** GET ?q= — the owner's foods and the catalog's, by the words typed; without words — the everyday foods by group */
export function GET({ url }) {
	const q = (url.searchParams.get('q') ?? '').slice(0, 80).trim();
	return json(q ? searchFoods(getDb(), q) : everydayFoods(getDb()));
}
