import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db.js';
import { loadSettings } from '#lib/server/settings.js';
import { goalVolumesDone } from '#lib/server/volume.js';
import { goalCheckHistory } from '#lib/server/review.js';

export function load({ params }) {
	const s = loadSettings(getDb());
	const goal = s.goals.find((g) => g.id === Number(params.id));
	if (!goal) error(404, 'Цель не найдена');
	return { ...s, goal, volumesDone: goalVolumesDone(getDb(), goal.id), checks: goalCheckHistory(getDb(), goal.id) };
}
