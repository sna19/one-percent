import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { foodTagsView, setFoodTag } from '#lib/server/food/lines.js';
import { InputError } from '#lib/server/settings.js';

/**
 * A food's tags of the red lines (Spec 014, step 2). GET ?ref= — the tags by name, the tags now, the lines it shows.
 * POST { ref, tag, on } — the owner puts a tag on or takes it off; answers the same.
 */
export function GET({ url }) {
	const ref = url.searchParams.get('ref') ?? '';
	if (!ref || ref === 'quick') error(404, 'Продукт не найден');
	return json(foodTagsView(getDb(), ref));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b) error(400, 'expected { ref, tag, on }');
	try {
		return json(setFoodTag(getDb(), b.ref, b.tag, b.on));
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
