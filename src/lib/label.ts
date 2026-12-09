import type { NutrientKey } from './food.js';

/**
 * A nutrition label's text (from the photo's OCR) → numbers per 100 g (owner 9.12.2026: «сфотографировать, и он возьмет
 * оттуда текст, и переведет в данные. Сканирование будет в основном на иврите»). The Israeli label («סימון תזונתי»)
 * is a table: a row per nutrient, a column «ל-100 גרם» and often «למנה»; English and Russian labels are read too.
 * The OCR is never trusted blindly: the result fills the form, the owner checks it before saving.
 */

/** what a row's words name; the more specific first («חומצות שומן רוויות» is saturated, not fat) */
const ROWS: { key: NutrientKey | 'salt' | 'kj' | 'skip'; words: string[] }[] = [
	{ key: 'skip', words: ['טרנס', 'trans', 'транс', 'פוליאול', 'polyol', 'חד בלתי', 'רב בלתי', 'monounsat', 'polyunsat', 'אומגה', 'omega'] },
	{ key: 'kj', words: ['קילוג', 'kj', 'кдж', 'kilojoule'] },
	{ key: 'kcal', words: ['אנרגיה', 'קלוריות', 'קלוריה', 'energy', 'calories', 'kcal', 'энергет', 'калори', 'ккал'] },
	{ key: 'sat', words: ['רווי', 'saturat', 'насыщ'] },
	{ key: 'sug', words: ['סוכר', 'sugar', 'сахар'] },
	{ key: 'chol', words: ['כולסטרול', 'cholesterol', 'холестер'] },
	{ key: 'fib', words: ['סיבים', 'סיבי', 'fiber', 'fibre', 'клетчат', 'волокн'] },
	{ key: 'p', words: ['חלבונ', 'protein', 'белк', 'белок'] },
	{ key: 'c', words: ['פחמימ', 'carbohydrate', 'carbs', 'углевод'] },
	{ key: 'f', words: ['שומנ', 'שומן', 'fat', 'жир'] },
	{ key: 'na', words: ['נתרן', 'sodium', 'натри'] },
	{ key: 'salt', words: ['מלח', 'salt', 'соль'] },
	{ key: 'k', words: ['אשלגן', 'potassium', 'калий', 'калия'] },
	{ key: 'ca', words: ['סידן', 'calcium', 'кальци'] },
	{ key: 'fe', words: ['ברזל', 'iron', 'желез'] },
	{ key: 'mg', words: ['מגנזיום', 'magnesium', 'магни'] }
];

export type LabelKey = NutrientKey | 'salt';
export interface LabelResult {
	/** per 100 g / ml as read, for the column chosen */
	values: Partial<Record<LabelKey, number>>;
	/** the label has two columns: the other one (per serving), to switch if the reading took the wrong one */
	other: Partial<Record<LabelKey, number>> | null;
	/** the per-100 column is the second one in the rows (as the header says) */
	swapped: boolean;
	/** a serving's grams, when the label names it */
	servingG: number | null;
	unit: 'g' | 'ml';
	/** how many nutrients were found: under 3 the photo was not read */
	found: number;
	/** calories disagree with protein, fat, carbs (and fibre) by more than 15% (after the repair below) */
	suspicious: boolean;
	/** numbers whose decimal point the photo lost, put back to agree with the calories: the form asks to check them */
	fixed: LabelKey[];
}

const num = (s: string) => Number(s.replace(',', '.'));
/** Hebrew without niqqud, quotes as one kind, lower case */
const clean = (s: string) =>
	s
		// the marks of direction OCR puts around Latin and digits in a Hebrew line
		.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
		.replace(/[֑-ׇ]/g, '')
		.replace(/[״“”]/g, '"')
		.replace(/[׳’`]/g, "'")
		.toLowerCase();

type Num = { v: number; /** written without a decimal point: «71» may be a «7.1» whose point was lost */ whole: boolean };
/** the numbers of a row: «7,1», «0.5», «פחות מ-0.5» / «<0.5» (read as 0) */
function numbersOf(line: string): Num[] {
	const out: Num[] = [];
	const re = /(פחות\s*מ[-־\s]*|less than\s*|менее\s*|<\s*)?(\d+(?:[.,]\d+)?)/g;
	for (const m of line.matchAll(re)) {
		// «100» of «ל-100 גרם» / «per 100 g» in a row is the column's name, not a value
		const after = line.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 6);
		if (m[2] === '100' && /^\s*(גר|g|מ"ל|ml|мл|г(?![а-я]))/.test(after)) continue;
		// «10%» is a share of a daily value (US labels) or of an ingredient, not an amount
		if (/^\s*%/.test(after)) continue;
		out.push(m[1] ? { v: 0, whole: false } : { v: num(m[2]), whole: !/[.,]/.test(m[2]) });
	}
	return out;
}

const energy = (x: { p?: number; c?: number; f?: number; fib?: number }) => (x.p ?? 0) * 4 + (x.c ?? 0) * 4 + (x.f ?? 0) * 9 + (x.fib ?? 0) * 2;

/**
 * A blurred photo loses decimal points («7.1» is read «71») and sometimes digits («452» → «42»). Two checks put them
 * back. The serving column: per serving ÷ per 100 g is the same share in every row of a label, so a row whose share
 * matches the others is confirmed as read (or with a point restored on both sides). The calories: protein, carbs,
 * fat and fibre are tried as read and a tenth of it (numbers without a point, from 10 up); the combination kept fits in
 * 100 g and comes closest to the calories, a change costing a little so nothing moves without a reason. When the
 * macros are confirmed and the calories are not, the calories are the misread number: counted from the macros.
 */
type Read = { values: LabelResult['values']; whole: Set<LabelKey>; other: LabelResult['values']; otherWhole: Set<LabelKey> };
function repair({ values, whole, other, otherWhole }: Read): LabelKey[] {
	const ratios = (Object.keys(values) as LabelKey[])
		.filter((k) => values[k]! > 0 && other[k]! > 0)
		.map((k) => other[k]! / values[k]!)
		.sort((a, b) => a - b);
	const share = ratios.length >= 3 ? ratios[Math.floor(ratios.length / 2)] : null;
	/** this value agrees with its serving column at the label's share */
	const agrees = (k: LabelKey, v: number) =>
		share !== null &&
		other[k] !== undefined &&
		v > 0 &&
		[other[k]!, ...(otherWhole.has(k) ? [other[k]! / 10] : [])].some((o) => Math.abs(o / v / share - 1) < 0.15);

	const keys = (['p', 'c', 'f', 'fib'] as const).filter((k) => values[k] !== undefined);
	const options = keys.map((k) => {
		const all = whole.has(k) && values[k]! >= 10 ? [values[k]!, values[k]! / 10] : [values[k]!];
		const sure = all.filter((v) => agrees(k, v));
		return sure.length ? sure : all;
	});
	type Best = { x: Record<string, number>; score: number };
	let best: Best | null = null as Best | null;
	const walk = (i: number, x: Record<string, number>, changes: number) => {
		if (i === keys.length) {
			const grams = keys.reduce((n, k) => n + x[k], 0);
			const fits = grams <= 102 && keys.every((k) => x[k] <= 100);
			const e = energy(x);
			const score = (fits ? 0 : 1e6) + (values.kcal ? Math.abs(values.kcal - e) / Math.max(values.kcal, e, 1) : 0) + changes * 0.1;
			if (!best || score < best.score) best = { x: { ...x }, score };
			return;
		}
		options[i].forEach((v) => walk(i + 1, { ...x, [keys[i]]: v }, changes + (v === values[keys[i]] ? 0 : 1)));
	};
	walk(0, {}, 0);
	const fixed: LabelKey[] = [];
	for (const k of keys)
		if (best!.x[k] !== values[k]) {
			values[k] = Math.round(best!.x[k] * 100) / 100;
			fixed.push(k);
		}
	for (const [part, of] of [
		['sug', 'c'],
		['sat', 'f']
	] as const)
		if (values[part] !== undefined && values[of] !== undefined && values[part]! > values[of]! && whole.has(part) && values[part]! / 10 <= values[of]!) {
			values[part] = values[part]! / 10;
			fixed.push(part);
		}
	const e = energy(values);
	const macrosSure = (['p', 'c', 'f'] as const).every((k) => values[k] !== undefined && (values[k] === 0 || agrees(k, values[k]!)));
	if (values.kcal !== undefined && macrosSure && !agrees('kcal', values.kcal) && Math.abs(values.kcal - e) / Math.max(values.kcal, e) > 0.25) {
		values.kcal = Math.round(e);
		fixed.push('kcal');
	}
	return fixed;
}

export function parseLabel(text: string): LabelResult {
	const lines = clean(text)
		.split(/\n+/)
		// the ingredients («רכיבים: קמח, סוכר, מלח…») name nutrients too, without being the table
		.filter((l) => !/רכיבים|ingredients|состав|עלול להכיל|may contain/.test(l))
		.join('\n')
		// a row a line; a label written in one sentence («белки 3 г, жиры 3,2 г…») — a row per comma
		.split(/\n+|[;,]\s+(?=\p{L})/u)
		.map((l) => l.trim())
		.filter(Boolean);
	// the header: «ל-100 גרם | למנה (30 גרם)» — which column comes first in the rows
	let swapped = false;
	let unit: 'g' | 'ml' = 'g';
	let servingG: number | null = null;
	for (const l of lines) {
		const hundred = l.search(/100\s*(גר|g|מ"ל|ml|мл|г)/);
		const serving = l.search(/מנה|serving|portion|порци/);
		if (hundred >= 0 && serving >= 0) swapped = serving < hundred;
		if (/100\s*(מ"ל|ml|мл)/.test(l)) unit = 'ml';
		const s = l.match(/(?:מנה|serving|portion|порци)[^\d]{0,24}(\d+(?:[.,]\d+)?)\s*(גר|g|מ"ל|ml|мл|г)/);
		if (s && servingG === null && num(s[1]) > 0 && num(s[1]) !== 100) servingG = num(s[1]);
	}
	const values: LabelResult['values'] = {};
	const other: LabelResult['values'] = {};
	const whole = new Set<LabelKey>();
	const otherWhole = new Set<LabelKey>();
	let kj: number | null = null;
	let two = 0;
	for (const l of lines) {
		const row = ROWS.find((r) => r.words.some((w) => l.includes(w)));
		if (!row || row.key === 'skip') continue;
		const ns = numbersOf(l);
		if (!ns.length) continue;
		// energy in one row as kcal and kJ («452 קק"ל / 1890 קי"ג»): the smaller of a pair ~4.18 apart is kcal
		if (row.key === 'kcal' && ns.length >= 2) {
			const near = (a: Num, b: Num) => a.v > 0 && Math.abs(b.v / a.v - 4.184) < 0.15;
			for (let i = 0; i + 1 < ns.length; i++) {
				if (near(ns[i], ns[i + 1])) ns.splice(i + 1, 1);
				else if (near(ns[i + 1], ns[i])) ns.splice(i, 1);
			}
		}
		const first = swapped && ns.length > 1 ? ns[1] : ns[0];
		const second = ns.length > 1 ? (swapped ? ns[0] : ns[1]) : undefined;
		if (row.key === 'kj') {
			kj ??= first.v;
			continue;
		}
		if (values[row.key] !== undefined) continue;
		values[row.key] = first.v;
		if (first.whole) whole.add(row.key);
		if (second !== undefined) {
			other[row.key] = second.v;
			if (second.whole) otherWhole.add(row.key);
			two++;
		}
	}
	if (values.kcal === undefined && kj !== null) values.kcal = Math.round(kj / 4.184);
	const fixed = repair({ values, whole, other, otherWhole });
	const macro = energy(values);
	const suspicious = values.kcal !== undefined && macro > 0 && Math.abs(values.kcal - macro) / Math.max(values.kcal, macro) > 0.15;
	return { values, other: two >= 2 ? other : null, swapped, servingG, unit, found: Object.keys(values).length, suspicious, fixed };
}
