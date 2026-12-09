import { empty, NUTRIENT_KEYS, ruPortion, type Nutrients, type Portion } from '../../food.js';

// read as text and parsed once: a 1.5 MB JSON typed by TypeScript would slow every check down
const files = import.meta.glob('./*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
type UsdaFood = [number, string, number, (number | null)[], [string, number][]];

/**
 * The catalog of foods that ships with the app: every food of USDA FoodData Central SR Legacy (7 793, public domain;
 * per 100 g, with USDA's own portion weights) and, over it, the everyday foods with Russian names and portions of
 * their own (scripts/food/catalog-ru.txt). Read once, kept in memory; searched by words.
 */
export interface CatalogFood {
	/** 'usda:<fdc id>' (a second everyday name on the same food: 'usda:<fdc id>#2') */
	ref: string;
	name: string;
	/** the English name of USDA */
	en: string;
	/** the Hebrew name (shown under a Russian one), null for a food of USDA only */
	he: string | null;
	group: string | null;
	per100: Nutrients;
	portions: Portion[];
	/** one of the everyday foods with a Russian name */
	everyday: boolean;
	/** words to search by, normalised */
	words: string;
}

/**
 * Words to compare: lower case, ё as е; Hebrew without niqqud and geresh (צ׳יפס = צ'יפס = ציפס) and with the final
 * letters as the ordinary ones, so a word typed halfway still matches.
 */
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
export const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[\u0591-\u05C7]/g, '')
		.replace(/ё/g, 'е')
		.replace(/[ךםןףץ]/g, (c) => FINAL[c])
		.replace(/['"`’׳״]/g, '')
		.replace(/[^\p{L}\p{N}%]+/gu, ' ')
		.trim();

let cache: { all: CatalogFood[]; byRef: Map<string, CatalogFood> } | null = null;

function load() {
	if (cache) return cache;
	const usda = JSON.parse(files['./usda.json']) as { keys: string[]; foods: UsdaFood[] };
	const ru = JSON.parse(files['./ru.json']) as { g: string; name: string; al: string[]; he: string[]; fdc: number; por: [string, number][] }[];
	const order = NUTRIENT_KEYS.map((k) => usda.keys.indexOf(k));
	const raw = new Map<number, UsdaFood>();
	for (const f of usda.foods) raw.set(f[0], f);
	const per100Of = (vals: (number | null)[]) => {
		const n = empty();
		NUTRIENT_KEYS.forEach((k, i) => (n[k] = order[i] >= 0 ? (vals[order[i]] ?? null) : null));
		// a food without a measured energy still has one: 4/9/4 kcal per g (and 7 for alcohol)
		if (n.kcal === null && (n.p !== null || n.f !== null || n.c !== null)) n.kcal = Math.round((n.p ?? 0) * 4 + (n.f ?? 0) * 9 + (n.c ?? 0) * 4 + (n.alc ?? 0) * 7);
		return n;
	};
	const all: CatalogFood[] = [];
	const used = new Set<number>();
	for (const r of ru) {
		const f = raw.get(r.fdc);
		if (!f) continue;
		// two everyday names on one USDA food (milk and a latte's milk) are two foods: «usda:<id>», «usda:<id>#2»
		const n = all.filter((x) => x.ref === `usda:${r.fdc}` || x.ref.startsWith(`usda:${r.fdc}#`)).length;
		used.add(r.fdc);
		all.push({
			ref: n ? `usda:${r.fdc}#${n + 1}` : `usda:${r.fdc}`,
			name: r.name,
			en: f[1],
			he: r.he[0] ?? null,
			group: r.g,
			per100: per100Of(f[3]),
			portions: r.por.map(([label, grams]) => ({ label, grams })),
			everyday: true,
			words: norm([r.name, ...r.al, ...r.he, f[1]].join(' '))
		});
	}
	for (const f of usda.foods) {
		if (used.has(f[0])) continue;
		const per100 = per100Of(f[3]);
		if (per100.kcal === null) continue;
		all.push({
			ref: `usda:${f[0]}`,
			name: f[1],
			en: f[1],
			he: null,
			group: null,
			per100,
			portions: f[4].map(([label, grams]) => ({ label: ruPortion(label), grams })),
			everyday: false,
			words: norm(f[1])
		});
	}
	cache = { all, byRef: new Map(all.map((x) => [x.ref, x])) };
	return cache;
}

export const catalogFood = (ref: string) => load().byRef.get(ref) ?? null;
export const everyday = () => load().all.filter((x) => x.everyday);

/**
 * Foods whose words start with every word asked (in any order): the everyday ones first, then those where the asked
 * word begins the name, then the shorter names — «кофе», «яйц», «chicken breast roasted».
 */
export function searchCatalog(q: string, limit = 40): CatalogFood[] {
	const asked = norm(q).split(' ').filter(Boolean);
	if (!asked.length) return [];
	const hits: { f: CatalogFood; score: number }[] = [];
	for (const f of load().all) {
		const words = ` ${f.words}`;
		if (!asked.every((w) => words.includes(` ${w}`))) continue;
		const name = norm(f.name);
		const score = (f.everyday ? 0 : 1000) + (name.startsWith(asked[0]) ? 0 : 100) + Math.min(name.length, 99);
		hits.push({ f, score });
	}
	return hits
		.sort((a, b) => a.score - b.score)
		.slice(0, limit)
		.map((x) => x.f);
}
