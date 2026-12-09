import { describe, expect, it } from 'vitest';
import { parseLabel } from './label.js';

describe('nutrition label', () => {
	it('reads an Israeli label: per 100 g first, per serving second, «less than» as 0', () => {
		const r = parseLabel(`סימון תזונתי
ערכים תזונתיים ל-100 גרם למנה (30 גרם)
אנרגיה (קלוריות) 452 136
חלבונים (גרם) 7,1 2.1
פחמימות (גרם) 62 18.6
מתוכן סוכרים (גרם) 21 6.3
שומנים (גרם) 19 5.7
מתוכם: חומצות שומן רוויות (גרם) 8.2 2.5
חומצות שומן טרנס (גרם) פחות מ-0.5 פחות מ-0.5
כולסטרול (מ״ג) 0 0
נתרן (מ״ג) 380 114
סיבים תזונתיים (גרם) 3.1 0.9`);
		expect(r.values).toEqual({ kcal: 452, p: 7.1, c: 62, sug: 21, f: 19, sat: 8.2, chol: 0, na: 380, fib: 3.1 });
		expect(r.other).toMatchObject({ kcal: 136, na: 114 });
		expect(r.servingG).toBe(30);
		expect(r.swapped).toBe(false);
		expect(r.suspicious).toBe(false);
	});
	it('takes the second column when the header puts the serving first; ml for drinks', () => {
		const r = parseLabel(`למנה (250 מ"ל) ל-100 מ"ל
אנרגיה 105 42
חלבונים 8 3.2
פחמימות 12 4.8
שומנים 2.5 1`);
		expect(r.swapped).toBe(true);
		expect(r.unit).toBe('ml');
		expect(r.values).toMatchObject({ kcal: 42, p: 3.2, c: 4.8, f: 1 });
		expect(r.servingG).toBe(250);
	});
	it('reads English and Russian labels, kJ beside kcal, salt in grams', () => {
		const en = parseLabel(`Nutrition per 100g
Energy 1890 kJ / 452 kcal
Fat 19 g
of which saturates 8.2 g
Carbohydrate 62 g
of which sugars 21 g
Protein 7.1 g
Salt 0.95 g`);
		expect(en.values).toMatchObject({ kcal: 452, f: 19, sat: 8.2, c: 62, sug: 21, p: 7.1, salt: 0.95 });
		const ru = parseLabel(`Пищевая ценность в 100 г: белки 3 г, жиры 3,2 г, углеводы 4,7 г
Энергетическая ценность 60 ккал`);
		expect(ru.values).toEqual({ p: 3, f: 3.2, c: 4.7, kcal: 60 });
		const kjOnly = parseLabel('אנרגיה (קילוג׳ול) 1000\nחלבונים 5');
		expect(kjOnly.values.kcal).toBe(239);
	});
	it('a photo that is not a label finds nothing; calories at odds with the macros are flagged', () => {
		expect(parseLabel('שלום עולם\n12345').found).toBe(0);
		expect(parseLabel('אנרגיה 900\nחלבונים 5\nפחמימות 10\nשומנים 1').suspicious).toBe(true);
	});
	it('puts back decimal points a blurred photo lost, by the calories (real OCR of a tilted, blurred label)', () => {
		const r = parseLabel(`סימון ‎mim‏
‏ערכים תזונתיים ל-100 גרם למנה (30 גרם).
אנרגיה (קלוריות) 452 16
חלבונים ‎(om)‏ 71 21
פחמימות (גרם) 62 186
מתוכן סוכרים (גרם) 21 63
שומנים (גרם) 19 57
מתוכם חומצות שומן רוויות (גרם) 82 25
חומצות שומן טרנס (גרם) פחות ‎0.5-n‏ פחות ‎0.5-n‏
‏כולסטרול (מ"ג) 0 0
נתרן (מ"ג) 380 4
סיבים תזונתיים (גרם) 31 09`);
		expect(r.values).toEqual({ kcal: 452, p: 7.1, c: 62, sug: 21, f: 19, sat: 8.2, chol: 0, na: 380, fib: 3.1 });
		expect(r.fixed.sort()).toEqual(['fib', 'p', 'sat']);
		expect(r.suspicious).toBe(false);
	});
	it('leaves numbers that agree with the calories as they are', () => {
		const r = parseLabel('אנרגיה 380\nחלבונים 12\nפחמימות 70\nשומנים 5\nסיבים 10');
		expect(r.values).toMatchObject({ p: 12, c: 70, f: 5, fib: 10 });
		expect(r.fixed).toEqual([]);
	});
	it('skips the ingredients and the % of daily value', () => {
		const r = parseLabel(`רכיבים: קמח חיטה, סוכר 12%, שמן דקלים, מלח
Total Fat 8g 10%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Protein 3g`);
		expect(r.values).toEqual({ f: 8, na: 160, c: 37, p: 3 });
	});
	it('a misread calorie number does not drag the rest down: the serving column confirms the macros, the calories are counted', () => {
		const r = parseLabel(`ערכים תזונתיים ל-100 גרם למנה )30 גרם)
אנרגיה (קלוריות) 42 16
חלבונים (גרם) 7.1 2.1
פחמימות (גרם) 62 18.6
מתוכן סוכרים (גרם) 21 6.3
שומנים (גרם) 19 5.7
מתוכם: חומצות שומן רוויות (גרם) 82 5
נתרן (מ"ג) 380 4
סיבים תזונתיים (גרם) 31 09`);
		// the serving column confirms protein, carbs and fat; the calories («42», per serving «16») do not agree — counted
		expect(r.values).toMatchObject({ kcal: 454, p: 7.1, c: 62, f: 19, sat: 8.2, fib: 3.1, sug: 21, na: 380 });
		expect(r.fixed.sort()).toEqual(['fib', 'kcal', 'sat']);
		expect(r.suspicious).toBe(false);
	});
	it('a fat misread on a blurred photo is flagged: the calories do not add up (real OCR of a phone-like shot)', () => {
		const r = parseLabel(`ערכים תזונתיים ל-100 גרם למנה )30 ‎(ow‏
‏אנרגיה (קלוריות) 452 16
חלבונים ‎(ow)‏ 71 21
פחמימות (גרם) 62 18.6
מתוכן סוכרים (גרם) 21 63
שומנים (גרם) 9 7.
מתוכם: חומצות שומן רוויות (גרם) 82 25
נתרן ‎(x*n)‏ 380 114
סיבים תזונתיים (גרם) 31 09`);
		expect(r.values).toMatchObject({ kcal: 452, p: 7.1, c: 62, f: 9, na: 380, fib: 3.1 });
		expect(r.suspicious).toBe(true);
	});
});
