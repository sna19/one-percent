import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { foodOf } from '#lib/server/food/diary.js';

/** GET ?ref= — one food with its portions (to change an entry's amount, to add a recent food in another amount) */
export function GET({ url }) {
	const f = foodOf(getDb(), url.searchParams.get('ref') ?? '');
	if (!f) error(404, 'Продукт не найден');
	return json(f);
}
