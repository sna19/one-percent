import { and, eq } from 'drizzle-orm';
import { CONDITION_FLAGS, MED_FLAGS, type HealthProfile } from '../../health.js';
import { isFoodTag, linesOf, tagsByName, withHand, type FoodTag } from '../../redlines.js';
import type { Db } from '../db.js';
import { customFoods, foodTags, healthProfile } from '../schema.js';
import { InputError } from '../settings.js';
import { catalogFood } from './catalog.js';

/**
 * Spec 014, step 2: a food's tags and the red lines it shows. By the name (the catalog's foods once, they do not
 * change), with the owner's hand over it (food_tags), shown by the health profile's flags (groups A and B).
 */

const autoCache = new Map<string, FoodTag[]>();

/** the tags a food gets by its names; a food no longer known — by the name its entry kept */
export function autoTags(db: Db, ref: string, fallbackName = ''): FoodTag[] {
	if (ref === 'quick') return [];
	const cached = autoCache.get(ref);
	if (cached) return cached;
	const f = catalogFood(ref);
	if (f) {
		const tags = tagsByName(f.words, f.group);
		autoCache.set(ref, tags);
		return tags;
	}
	if (ref.startsWith('custom:')) {
		const r = db.select({ name: customFoods.name, brand: customFoods.brand }).from(customFoods).where(eq(customFoods.id, Number(ref.slice(7)))).get();
		if (r) return tagsByName(`${r.name} ${r.brand ?? ''}`);
	}
	return fallbackName ? tagsByName(fallbackName) : [];
}

const handOf = (db: Db, ref: string) => db.select({ tag: foodTags.tag, on: foodTags.on }).from(foodTags).where(eq(foodTags.ref, ref)).all();

/** the food's tags: by name, then the owner's hand */
export const tagsOfFood = (db: Db, ref: string, fallbackName = ''): FoodTag[] => (ref === 'quick' ? [] : withHand(autoTags(db, ref, fallbackName), handOf(db, ref)));

/** the profile's flags only (read here, not through the program, to keep the modules apart) */
export function flagsOf(db: Db): Pick<HealthProfile, 'medFlags' | 'conditionFlags'> {
	const r = db.select({ med: healthProfile.medFlags, cond: healthProfile.conditionFlags }).from(healthProfile).where(eq(healthProfile.id, 1)).get();
	const parse = <T extends string>(s: string | undefined, known: readonly { key: T }[]): T[] => {
		try {
			const v = JSON.parse(s ?? '[]');
			return Array.isArray(v) ? v.filter((x): x is T => known.some((k) => k.key === x)) : [];
		} catch {
			return [];
		}
	};
	return { medFlags: parse(r?.med, MED_FLAGS), conditionFlags: parse(r?.cond, CONDITION_FLAGS) };
}

/**
 * The lines of foods, read once per list: `lines(ref, name)` for each. The profile is read once; a food's hand —
 * when it is asked.
 */
export function linesReader(db: Db) {
	const flags = flagsOf(db);
	const memo = new Map<string, FoodTag[]>();
	return (ref: string, fallbackName = ''): FoodTag[] => {
		const key = `${ref}|${ref.startsWith('usda:') || ref.startsWith('moh:') || ref.startsWith('off:') || ref.startsWith('mix:') ? '' : fallbackName}`;
		let x = memo.get(key);
		if (!x) memo.set(key, (x = linesOf(tagsOfFood(db, ref, fallbackName), flags)));
		return x;
	};
}

/** what the sheet «Метки продукта» shows: the tags by name, the tags now, the lines shown */
export function foodTagsView(db: Db, ref: string) {
	const auto = autoTags(db, ref);
	const tags = tagsOfFood(db, ref);
	return { ref, auto, tags, lines: linesOf(tags, flagsOf(db)) };
}

/** the owner puts a tag on a food or takes it off; the same as the name says — the hand is forgotten */
export function setFoodTag(db: Db, ref: unknown, tag: unknown, on: unknown) {
	const known =
		typeof ref === 'string' &&
		(!!catalogFood(ref) || (ref.startsWith('custom:') && !!db.select({ id: customFoods.id }).from(customFoods).where(eq(customFoods.id, Number(ref.slice(7)))).get()));
	if (!known) throw new InputError('Нет такого продукта');
	if (!isFoodTag(tag)) throw new InputError('Нет такой метки');
	if (typeof on !== 'boolean') throw new InputError('Нужно: поставить или снять');
	const byName = autoTags(db, ref).includes(tag);
	if (byName === on) db.delete(foodTags).where(and(eq(foodTags.ref, ref), eq(foodTags.tag, tag))).run();
	else
		db.insert(foodTags)
			.values({ ref, tag, on })
			.onConflictDoUpdate({ target: [foodTags.ref, foodTags.tag], set: { on } })
			.run();
	return foodTagsView(db, ref);
}
