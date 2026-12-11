import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { InputError } from '#lib/server/settings.js';
import { createSkillTab, deleteSkillTab, listSkillTabs, orderSkillTabs, renameSkillTab, setGoalTab, setSkillTabSkin } from '#lib/server/skillTabs.js';

const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : error(400, 'expected integer id'));

/** 9.12.2026 — the tabs of «Навыки». POST { action: create | rename | delete | order | skin | goal, … } → { tabs }. */
export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (!b || typeof b.action !== 'string') error(400, 'expected { action, … }');
	const db = getDb();
	try {
		let id: number | undefined;
		switch (b.action) {
			case 'create':
				id = createSkillTab(db, b.name);
				break;
			case 'rename':
				renameSkillTab(db, int(b.id), b.name);
				break;
			case 'delete':
				deleteSkillTab(db, int(b.id));
				break;
			case 'order':
				orderSkillTabs(db, b.ids);
				break;
			case 'skin':
				setSkillTabSkin(db, int(b.id), b.skin ?? null);
				break;
			case 'goal':
				setGoalTab(db, int(b.goalId), b.tabId === null ? null : int(b.tabId));
				break;
			default:
				error(400, 'unknown action');
		}
		return json({ ok: true, id, tabs: listSkillTabs(db) });
	} catch (e) {
		if (e instanceof InputError) error(400, e.message);
		throw e;
	}
}
