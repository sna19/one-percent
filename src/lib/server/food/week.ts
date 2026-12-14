import type { DateStr } from '../../dates.js';
import { fmt, type Meal } from '../../food.js';
import { WEEKDAY_SHORT, type DayType, type Place } from '../../plan.js';
import type { DishTag } from './dishes.js';

/**
 * Spec 015, step 4: the generator of the week — deterministic, no AI. It fills the open meals of a week by the type of
 * each day and the rules of the week from the registry; it starts from the template turned by `seed` and changes one
 * meal at a time while that makes the week better. A rule it cannot meet (pinned dishes leave no room) does not break
 * the plan: `weekWarnings` says it in words. Pure: no database here.
 */

export interface GenDish {
	code: string;
	slot: Meal;
	name: string;
	place: Place;
	days?: DayType[];
	night?: boolean;
	tags: DishTag[];
	kcal: number;
}

export interface WeekRules {
	legumes: number;
	fish: number;
	redMeat: number;
	repeat: number;
	dayMin: number;
	dayMax: number;
	/** kcal over the dishes: coffee with milk, a second fruit */
	reserve: number;
	/** the free meal counts as this */
	freeKcal: number;
}

export interface Cell {
	date: DateStr;
	type: DayType;
	slot: Meal;
	/** null — the free meal */
	code: string | null;
	/** eaten, pinned, a past day: the generator does not touch it */
	fixed: boolean;
	/** where the rotation starts: the template's dish */
	base?: string | null;
}

/**
 * The dishes a meal of a day may take: of its slot; a dish of the office only on an office day, and an office day's
 * lunch only from the office (the canteen, a box from home); a dish of some days only on them; the night shift's never.
 */
export function candidates(dishes: GenDish[], type: DayType, slot: Meal): GenDish[] {
	return dishes
		.filter((d) => d.slot === slot && !d.night && (!d.days || d.days.includes(type)))
		.filter((d) => (d.place === 'office' ? type === 'office' : !(slot === 'lunch' && type === 'office' && d.place === 'home')))
		.sort((a, b) => a.code.localeCompare(b.code));
}

interface Tally {
	legumes: number;
	fish: number;
	redMeat: number;
	times: Map<string, number>;
	days: Map<DateStr, number>;
	/** the same dish in the same meal two days running */
	runs: number;
}

function tally(cells: Cell[], by: Map<string, GenDish>, rules: WeekRules): Tally {
	const t: Tally = { legumes: 0, fish: 0, redMeat: 0, times: new Map(), days: new Map(), runs: 0 };
	const at = new Map(cells.map((c) => [`${c.date}|${c.slot}`, c.code]));
	for (const c of cells) {
		const d = c.code ? by.get(c.code) : undefined;
		t.days.set(c.date, (t.days.get(c.date) ?? rules.reserve) + (c.code === null ? rules.freeKcal : (d?.kcal ?? 0)));
		if (!d) continue;
		if (d.tags.includes('legume')) t.legumes++;
		if (d.tags.includes('fish')) t.fish++;
		if (d.tags.includes('red_meat')) t.redMeat++;
		t.times.set(d.code, (t.times.get(d.code) ?? 0) + 1);
		const prev = new Date(`${c.date}T00:00:00Z`);
		prev.setUTCDate(prev.getUTCDate() - 1);
		if (at.get(`${prev.toISOString().slice(0, 10)}|${c.slot}`) === c.code) t.runs++;
	}
	return t;
}

/** how far the week is from its rules: a rule's miss weighs 10 a meal, a day's calories 1 per 20 kcal, a run 1 */
function score(cells: Cell[], by: Map<string, GenDish>, rules: WeekRules): number {
	const t = tally(cells, by, rules);
	let s = 10 * (Math.max(0, rules.legumes - t.legumes) + Math.max(0, rules.fish - t.fish) + Math.max(0, t.redMeat - rules.redMeat));
	for (const n of t.times.values()) s += 10 * Math.max(0, n - rules.repeat);
	for (const k of t.days.values()) s += Math.max(0, rules.dayMin - k, k - rules.dayMax) / 20;
	return s + t.runs;
}

/** fills the open cells: the template turned by `seed`, then one meal at a time while the week gets better */
export function generate(cells: Cell[], dishes: GenDish[], rules: WeekRules, seed: number): Cell[] {
	const by = new Map(dishes.map((d) => [d.code, d]));
	const out = cells.map((c) => ({ ...c }));
	const open = out.filter((c) => !c.fixed);
	for (const c of open) {
		const cand = candidates(dishes, c.type, c.slot);
		const i = Math.max(0, cand.findIndex((d) => d.code === c.base));
		c.code = cand.length ? cand[(i + seed) % cand.length].code : null;
	}
	let best = score(out, by, rules);
	for (let pass = 0; pass < 30 && best > 0; pass++) {
		let better = false;
		for (const c of open) {
			const was = c.code;
			let pick = was;
			for (const d of candidates(dishes, c.type, c.slot)) {
				if (d.code === was) continue;
				c.code = d.code;
				const s = score(out, by, rules);
				if (s < best) {
					best = s;
					pick = d.code;
					better = true;
				}
			}
			c.code = pick;
		}
		if (!better) break;
	}
	return out;
}

/** the rules the week does not meet, in words; empty — all met. A day's calories — from `from` on: a past day is past */
export function weekWarnings(cells: Cell[], dishes: GenDish[], rules: WeekRules, from: DateStr = ''): string[] {
	const by = new Map(dishes.map((d) => [d.code, d]));
	const t = tally(cells, by, rules);
	const w: string[] = [];
	if (t.legumes < rules.legumes) w.push(`Бобовые — ${t.legumes} из ${rules.legumes} приёмов за неделю.`);
	if (t.fish < rules.fish) w.push(`Рыба — ${t.fish} из ${rules.fish} приёмов за неделю.`);
	if (t.redMeat > rules.redMeat) w.push(`Красное мясо — ${t.redMeat} раза, не больше ${rules.redMeat}.`);
	for (const [code, n] of t.times) if (n > rules.repeat) w.push(`«${by.get(code)!.name}» — ${n} раза, не больше ${rules.repeat}.`);
	for (const [date, k] of t.days) {
		if (date < from) continue;
		const day = WEEKDAY_SHORT[new Date(`${date}T00:00:00Z`).getUTCDay()];
		if (k < rules.dayMin) w.push(`${day}: ≈${fmt(k)} ккал с запасом — меньше ${fmt(rules.dayMin)}.`);
		else if (k > rules.dayMax) w.push(`${day}: ≈${fmt(k)} ккал с запасом — больше ${fmt(rules.dayMax)}.`);
	}
	return w;
}
