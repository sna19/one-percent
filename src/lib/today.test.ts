import { describe, expect, it } from 'vitest';
import { byTabs, clampToGroup, weekProgress, dayTitle, doseHint, habitHorizon, REST_TAB, skillTabStrip, tabOf, tapAmount, todayLists } from './today.js';
import type { PracticeView } from './types.js';

const P = (o: Partial<PracticeView> & { id: number; goalId: number }): PracticeView => ({
	title: `p${o.id}`,
	unit: 'мин',
	minDose: 5,
	normDose: 15,
	color: 'blue',
	goalTitle: `goal${o.goalId}`,
	goalOrder: o.goalId,
	categoryId: 1,
	categoryName: 'cat',
	categoryOrder: 1,
	formatId: null,
	formatName: null,
	formatOrder: null,
	defaultDays: [],
	note: null,
	noteUpdatedAt: null,
	showNoteFull: false,
	checklistMarks: false,
	recommended: false,
	createdOn: '2026-11-01',
	lastDone: null,
	...o
});

const T = '2026-11-09';
const practices = [
	P({ id: 1, goalId: 1, lastDone: '2026-11-08' }), // planned, done today
	P({ id: 2, goalId: 2, lastDone: '2026-11-02' }), // planned, not done, long without
	P({ id: 3, goalId: 3, lastDone: '2026-11-07' }), // planned, partial (below min)
	P({ id: 4, goalId: 4 }), // not planned, done → bonus
	P({ id: 5, goalId: 5 }) // not planned, not done → other
];
const plan = new Set([1, 2, 3].map((id) => `${id}|${T}`));
const isPlanned = (id: number, d: string) => plan.has(`${id}|${d}`);
const marks: Record<string, number> = { [`1|${T}`]: 15, [`3|${T}`]: 2, [`4|${T}`]: 15 };
const amountOf = (id: number, d: string) => marks[`${id}|${d}`];

describe('todayLists', () => {
	const l = todayLists(practices, T, isPlanned, amountOf);
	it('splits into to do, done (with bonus) and other', () => {
		expect(l.todo.map((p) => p.id)).toEqual([2, 3]);
		expect(l.done.map((d) => [d.p.id, d.bonus])).toEqual([
			[1, false],
			[4, true]
		]);
		expect(l.other.map((p) => p.id)).toEqual([5]);
	});
	it('counts the plan and picks the goal waiting longest', () => {
		expect([l.plannedDone, l.planned]).toEqual([1, 3]);
		expect(l.top).toBe('goal2');
	});
	it('no top when the plan for today is done', () => {
		const all: Record<string, number> = { ...marks, [`2|${T}`]: 15, [`3|${T}`]: 15 };
		expect(todayLists(practices, T, isPlanned, (id, d) => all[`${id}|${d}`]).top).toBeUndefined();
	});
});

describe('recommended (task 12)', () => {
	it('come first in «other», each group in the common order; planned ones are not repeated', () => {
		const ps = [
			P({ id: 1, goalId: 1, recommended: true }), // planned: stays in to do
			P({ id: 2, goalId: 2 }),
			P({ id: 3, goalId: 3, recommended: true }),
			P({ id: 4, goalId: 4 }),
			P({ id: 5, goalId: 5, recommended: true })
		];
		const l = todayLists(ps, T, (id) => id === 1, () => undefined);
		expect(l.todo.map((p) => p.id)).toEqual([1]);
		expect(l.other.map((p) => p.id)).toEqual([3, 5, 2, 4]);
		expect(l.planned).toBe(1);
	});
});

describe('labels', () => {
	it('day title and dose hint', () => {
		expect(dayTitle('2026-11-09')).toBe('Пн, 9 ноября');
		expect(doseHint({ minDose: 5, normDose: 15, unit: 'мин' })).toBe('мин 5 · норма 15 мин');
		expect(doseHint({ minDose: 1, normDose: 1, unit: 'трен' })).toBe('норма 1 трен');
	});
});

describe('reorder', async () => {
	const { mergeOrder, moveTo } = await import('./today.js');
	it('a list reorders inside the slots its practices held', () => {
		// overall 1..6; the list shows 2, 4, 5 and becomes 5, 2, 4
		expect(mergeOrder([1, 2, 3, 4, 5, 6], [5, 2, 4])).toEqual([1, 5, 3, 2, 4, 6]);
	});
	it('moveTo', () => {
		expect(moveTo([1, 2, 3, 4], 4, 0)).toEqual([4, 1, 2, 3]);
		expect(moveTo([1, 2, 3, 4], 1, 2)).toEqual([2, 3, 1, 4]);
		expect(moveTo([1, 2, 3], 2, 9)).toEqual([1, 3, 2]);
	});
	it('a goal paused by plan last week does not win priority for the pause (Spec 010 «Ротация»)', () => {
		// goal2 last done Nov 2; week Nov 1–7 paused → only Nov 8 counts (N=1); goal3 last done Nov 7 → N=1, first in list wins ties
		const paused = new Map([[2, new Set(['2026-11-01'])]]);
		const p3 = practices.map((p) => (p.id === 3 ? { ...p, lastDone: '2026-11-06' } : p)); // N=2
		expect(todayLists(p3, T, isPlanned, amountOf).top).toBe('goal2');
		expect(todayLists(p3, T, isPlanned, amountOf, (g) => paused.get(g)).top).toBe('goal3');
	});
});

describe('9.12.2026: tabs of «Навыки» and a counter', () => {
	it('a tap: a counter adds a glass, past the norm too; any other skill toggles the norm', () => {
		const water = { minDose: 5, normDose: 10, tapStep: 1 };
		expect(tapAmount(water, undefined)).toBe(1);
		expect(tapAmount(water, 4)).toBe(5);
		expect(tapAmount(water, 10)).toBe(11);
		const read = { minDose: 1, normDose: 3, tapStep: null };
		expect(tapAmount(read, undefined)).toBe(3);
		expect(tapAmount(read, 0.5)).toBe(3);
		expect(tapAmount(read, 1)).toBe(0);
	});

	it('the strip: the owner\'s tabs, «Остальное» only when a goal is in no tab or in a gone one', () => {
		const tabs = [
			{ id: 1, name: 'Жизненно важные' },
			{ id: 2, name: 'Работа' }
		];
		const ids = new Set(tabs.map((t) => t.id));
		expect(skillTabStrip(tabs, [{ goalTabId: 1 }, { goalTabId: 2 }]).map((t) => t.id)).toEqual([1, 2]);
		expect(skillTabStrip(tabs, [{ goalTabId: 1 }, { goalTabId: null }]).map((t) => t.name)).toEqual(['Жизненно важные', 'Работа', 'Остальное']);
		expect(tabOf({ goalTabId: 9 }, ids)).toBe(REST_TAB);
		expect(tabOf({ goalTabId: 2 }, ids)).toBe(2);
		expect(skillTabStrip([], [{ goalTabId: null }])).toEqual([]);
	});
});

describe('10.12.2026: the habit\'s horizon', () => {
	it('counts toward ~66 repetitions, then says it usually runs by itself', () => {
		expect(habitHorizon(23)).toMatch(/^Повторений: 23 из ~66/);
		expect(habitHorizon(70)).toMatch(/^Повторений: 70\. Обычно/);
	});
});

describe('«🌐» — all the skills (19.12.2026)', () => {
	const ps = [
		{ id: 1, goalTabId: 2 },
		{ id: 2, goalTabId: null },
		{ id: 3, goalTabId: 1 },
		{ id: 4, goalTabId: 2 },
		{ id: 5, goalTabId: 1 }
	];
	const strip = [{ id: 2 }, { id: 1 }, { id: REST_TAB }];
	const tabIds = new Set([1, 2]);
	it('goes by the tabs’ order, then by the practices’ own; «Остальное» last', () => {
		expect(byTabs(ps, (p) => p, strip, tabIds, [5, 4, 3, 2, 1]).map((p) => p.id)).toEqual([4, 1, 5, 3, 2]);
		expect(byTabs(ps, (p) => p, strip, tabIds, [1, 2, 3, 4, 5]).map((p) => p.id)).toEqual([1, 4, 3, 5, 2]);
	});
	it('a dragged card stays among its tab’s cards', () => {
		const ids = [1, 4, 3, 5, 2];
		const g = (id: number) => tabOf(ps.find((p) => p.id === id)!, tabIds);
		// 3 (tab 1) pulled to the very top lands first of tab 1; pulled to the bottom — last of tab 1
		expect(clampToGroup(ids, 3, 0, g)).toBe(2);
		expect(clampToGroup(ids, 3, 4, g)).toBe(3);
		expect(clampToGroup(ids, 1, 1, g)).toBe(1);
		// alone in its tab — it does not move
		expect(clampToGroup(ids, 2, 0, g)).toBe(4);
	});
});

describe('the week’s target — 150 мин (19.12.2026)', () => {
	const days = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
	const marks: Record<string, number> = { '2026-12-13': 30, '2026-12-15': 45, '2026-12-16': 12.5 };
	const a = (d: string) => marks[d];
	it('sums the week; the pace mark goes evenly through today', () => {
		expect(weekProgress(150, days, '2026-12-16', a)).toEqual({ done: 87.5, target: 150, pace: (150 * 4) / 7, elapsed: 4, current: true });
		// a past week — judged whole; a future one — no pace yet
		expect(weekProgress(150, days, '2026-12-25', a)!.pace).toBe(150);
		expect(weekProgress(150, days, '2026-12-01', a)!.pace).toBe(0);
	});
	it('no target — nothing to draw', () => {
		expect(weekProgress(null, days, '2026-12-16', a)).toBeNull();
		expect(weekProgress(0, days, '2026-12-16', a)).toBeNull();
	});
});
