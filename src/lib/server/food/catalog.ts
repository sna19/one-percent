import { empty, NUTRIENT_KEYS, ruPortion, type FoodKind, type Nutrients, type Portion } from '../../food.js';

// read as text and parsed once: a 1.5 MB JSON typed by TypeScript would slow every check down
const files = import.meta.glob('./*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
type UsdaFood = [number, string, number, (number | null)[], [string, number][]];
/** [ref, name, sub, values by keys, portions, kind ('p' vegetables or fruit, 'l' a drink, ''), other barcodes of the same product?] */
type IlFood = [string, string, string | null, (number | null)[], [string, number][], string, string[]?];

/**
 * The catalog of foods that ships with the app, read once and kept in memory, searched by words:
 * - the everyday foods with Russian and Hebrew names and portions of their own (scripts/food/catalog-{ru,he}.txt);
 * - Israel (owner 9.12.2026: «все продукты и их калорийные данные в Израиле на иврите»): the Ministry of Health's
 *   national database «צמרת» (4 600 foods and dishes, brands among them, Hebrew portions) and the products sold in
 *   Israel from Open Food Facts (labels, barcodes) — scripts/food/build-il.py;
 * - every food of USDA FoodData Central SR Legacy (7 793, public domain), in English.
 */
export type CatalogSource = 'everyday' | 'moh' | 'off' | 'usda';
export interface CatalogFood {
	/** 'usda:<fdc id>' (a second everyday name on the same food: 'usda:<fdc id>#2'), 'mix:<fdc id>-<fdc id>…' (a dish of
	 * several), 'moh:<code>', 'off:<barcode>' */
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
	source: CatalogSource;
	kind: FoodKind;
	/** the line under the name: the Hebrew name of an everyday food, the English one of the Ministry's, a brand */
	sub: string | null;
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

/** the everyday groups: vegetables and fruit, drinks */
const kindOfGroup = (g: string): FoodKind => (g === 'Овощи' || g === 'Фрукты и ягоды' ? 'produce' : g === 'Напитки' ? 'drink' : null);
/** USDA's categories: 9 fruits and juices, 11 vegetables, 14 beverages */
const kindOfUsda = (cat: number, desc: string): FoodKind =>
	cat === 14 || (cat === 9 && /\bjuice|nectar|drink/i.test(desc)) ? 'drink' : cat === 9 || cat === 11 ? 'produce' : null;

let cache: { all: CatalogFood[]; byRef: Map<string, CatalogFood> } | null = null;

function load() {
	if (cache) return cache;
	const usda = JSON.parse(files['./usda.json']) as { keys: string[]; foods: UsdaFood[] };
	const ru = JSON.parse(files['./ru.json']) as { g: string; name: string; al: string[]; he: string[]; fdc: number; por: [string, number][]; mix?: [number, number][] }[];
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
		if (r.mix) {
			// a dish of several foods (an Israeli salad: cucumber, tomato, pepper, onion): grams of each in 100 g
			const parts = r.mix.map(([id, g]) => [raw.get(id), g] as const);
			if (parts.some(([x]) => !x)) continue;
			const per100 = empty();
			for (const k of NUTRIENT_KEYS) {
				const vals = parts.map(([x, g]) => [per100Of(x![3])[k], g] as const);
				per100[k] = vals.some(([v]) => v === null) ? null : Math.round(vals.reduce((n, [v, g]) => n + (v! * g) / 100, 0) * 1000) / 1000;
			}
			all.push({
				ref: `mix:${r.mix.map(([id]) => id).join('-')}`,
				name: r.name,
				en: parts.map(([x]) => x![1]).join(' + '),
				he: r.he[0] ?? null,
				group: r.g,
				per100,
				portions: r.por.map(([label, grams]) => ({ label, grams })),
				everyday: true,
				source: 'everyday',
				kind: kindOfGroup(r.g),
				sub: r.he[0] ?? null,
				words: norm([r.name, ...r.al, ...r.he].join(' '))
			});
			continue;
		}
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
			source: 'everyday',
			// a latte is milk: its sugar is the milk's own (the red label leaves plain milk alone)
			kind: /^milk\b/i.test(f[1]) ? null : kindOfGroup(r.g),
			sub: r.he[0] ?? null,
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
			source: 'usda',
			kind: kindOfUsda(f[2], f[1]),
			sub: null,
			words: norm(f[1])
		});
	}
	if (files['./il.json']) {
		const il = JSON.parse(files['./il.json']) as { keys: string[]; foods: IlFood[] };
		const at = NUTRIENT_KEYS.map((k) => il.keys.indexOf(k));
		for (const [ref, name, sub, vals, por, kind, codes] of il.foods) {
			const per100 = empty();
			NUTRIENT_KEYS.forEach((k, i) => (per100[k] = at[i] >= 0 ? (vals[at[i]] ?? null) : null));
			all.push({
				ref,
				name,
				en: '',
				he: name,
				group: null,
				per100,
				portions: por.map(([label, grams]) => ({ label, grams })),
				everyday: false,
				source: ref.startsWith('off:') ? 'off' : 'moh',
				kind: kind === 'p' ? 'produce' : kind === 'l' ? 'drink' : null,
				sub,
				// a barcode is a word too: typed or, later, scanned
				words: norm(`${name} ${sub ?? ''} ${ref.startsWith('off:') ? ref.slice(4) : ''} ${codes?.join(' ') ?? ''}`)
			});
		}
	}
	cache = { all, byRef: new Map(all.map((x) => [x.ref, x])) };
	return cache;
}

export const catalogFood = (ref: string) => load().byRef.get(ref) ?? null;
export const everyday = () => load().all.filter((x) => x.everyday);

/** the order of the sources in the results: the everyday foods, Israel's database, the shops' labels, USDA */
const RANK: Record<CatalogSource, number> = { everyday: 0, moh: 300, off: 400, usda: 1000 };

/**
 * Foods whose words start with every word asked (in any order): by source (RANK), then those where the asked word
 * begins the name (or a part of it after a comma), whole words before beginnings, then the shorter names — «кофе», «яйц», «קוטג 5», «chicken breast roasted», a barcode.
 */
export function searchCatalog(q: string, limit = 40): CatalogFood[] {
	const asked = norm(q).split(' ').filter(Boolean);
	if (!asked.length) return [];
	const hits: { f: CatalogFood; score: number }[] = [];
	for (const f of load().all) {
		const words = ` ${f.words}`;
		if (!asked.every((w) => words.includes(` ${w}`))) continue;
		// the name shown, and the Hebrew one of an everyday food
		const heads = (f.he && f.he !== f.name ? [f.name, f.he] : [f.name]).map(norm);
		// the Ministry of Health names the kind first: «חטיף בוטנים, במבה, אסם» — a later part counts, a little less
		const lead = heads.some((h) => h.startsWith(asked[0]))
			? 0
			: [f.name, f.he ?? ''].some((n) => n.split(',').some((p) => norm(p).startsWith(asked[0])))
				? 50
				: 100;
		// «חלב» is milk before «חלבה»: whole words first
		const whole = asked.every((w) => `${words} `.includes(` ${w} `)) ? -40 : 0;
		const score = RANK[f.source] + lead + whole + Math.min(...heads.map((h) => h.length), 99);
		hits.push({ f, score });
	}
	return hits
		.sort((a, b) => a.score - b.score)
		.slice(0, limit)
		.map((x) => x.f);
}
