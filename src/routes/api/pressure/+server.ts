import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { addReading, archiveFactor, deleteEvent, deleteReading, orderFactors, pressureData, saveEvent, saveFactor, setDay, updateReading } from '#lib/server/pressure.js';
import { InputError } from '#lib/server/settings.js';

/**
 * Blood pressure. GET — every reading and day. POST { action: 'add', …reading } | { action: 'update', id, …reading } |
 * { action: 'delete', id } | { action: 'day', date, note?, values?: { [factorId]: value | null } } |
 * { action: 'factor', id?, …factor } | { action: 'archive', id, on } | { action: 'order', ids } |
 * { action: 'event', id?, date, label } | { action: 'eventDelete', id }; answers with everything again.
 */
export function GET() {
	return json(pressureData(getDb()));
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	try {
		if (b.action === 'add') addReading(db, b);
		else if (b.action === 'update') updateReading(db, b.id, b);
		else if (b.action === 'delete') deleteReading(db, b.id);
		else if (b.action === 'day') setDay(db, b.date, b);
		else if (b.action === 'factor') saveFactor(db, b);
		else if (b.action === 'archive') archiveFactor(db, b.id, b.on !== false);
		else if (b.action === 'order') orderFactors(db, b.ids);
		else if (b.action === 'event') saveEvent(db, b);
		else if (b.action === 'eventDelete') deleteEvent(db, b.id);
		else error(400, 'unknown action');
		return json(pressureData(db));
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
