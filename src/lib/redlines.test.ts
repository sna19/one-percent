import { describe, expect, it } from 'vitest';
import { isAvoided, LINE, linesOf, reasonOf, RED_LINES, tagsByName, withHand } from './redlines.js';

const none = { medFlags: [], conditionFlags: [] };

describe('red lines', () => {
	it('tags by name, in Russian, Hebrew and English, without the look-alikes', () => {
		expect(tagsByName('Колбаса варёная')).toContain('processed_meat');
		expect(tagsByName('נקניקיות עוף')).toContain('processed_meat');
		expect(tagsByName('Sausage, pork, cooked')).toContain('processed_meat');
		expect(tagsByName('Печень куриная')).toContain('organ_meat');
		// «печенье» is not «печень», «сельдерей» is not «сельдь», olive oil is not an olive, «оливковое» neither
		expect(tagsByName('Печенье овсяное')).not.toContain('organ_meat');
		expect(tagsByName('Сельдерей')).not.toContain('salty_fish');
		expect(tagsByName('Масло оливковое')).not.toContain('pickled');
		expect(tagsByName('Оливки')).toContain('pickled');
		expect(tagsByName('Сок апельсиновый')).toContain('juice');
		expect(tagsByName('Сок лимонный')).not.toContain('juice');
		expect(tagsByName('Нектарин')).not.toContain('juice');
		expect(tagsByName('Кока-кола зеро')).not.toContain('sugary_drink');
		expect(tagsByName('Батончик злаковый')).not.toContain('refined_flour');
		expect(tagsByName('Хлеб цельнозерновой')).toEqual(expect.arrayContaining(['bread', 'whole_grain']));
		expect(tagsByName('Хлеб цельнозерновой')).not.toContain('refined_flour');
		expect(tagsByName('Соевый соус')).toContain('sauce');
		expect(tagsByName('רוטב סויה מופחת נתרן')).not.toContain('sauce');
		expect(tagsByName('Виноград')).not.toContain('alcohol');
		expect(tagsByName('Вино красное')).toContain('alcohol');
		expect(tagsByName('Чечевица варёная', 'Бобовые')).toContain('legume');
	});

	it('the hand adds a tag and takes one off', () => {
		expect(withHand(['nuts', 'salty_snack'], [{ tag: 'salty_snack', on: false }, { tag: 'legume', on: true }, { tag: 'nonsense', on: true }]).sort()).toEqual(['legume', 'nuts']);
	});

	it('groups A and B show only with a flag of the profile; D gives way to a stronger line', () => {
		expect(linesOf(['grapefruit'], none)).toEqual([]);
		expect(linesOf(['grapefruit'], { medFlags: ['grapefruit'], conditionFlags: [] })).toEqual(['grapefruit']);
		expect(linesOf(['juice'], { medFlags: [], conditionFlags: ['liver'] })).toEqual(['juice']);
		expect(linesOf(['processed_meat', 'red_meat'], none)).toEqual(['processed_meat']);
		expect(linesOf(['bread'], none)).toEqual(['bread']);
		// beer is group B; without the flag only its alcohol limit is left
		expect(linesOf(['beer', 'alcohol'], none)).toEqual(['alcohol']);
		expect(linesOf(['beer', 'alcohol'], { medFlags: [], conditionFlags: ['uric'] })).toEqual(['beer']);
		expect(isAvoided(['processed_meat'])).toBe(true);
		expect(isAvoided(['bread'])).toBe(false);
	});

	it('every line has a reason; a limit comes from the registry', () => {
		for (const l of RED_LINES) {
			expect(l.reason.length).toBeGreaterThan(10);
			expect(!!l.limit).toBe(l.group === 'D');
			if (l.group === 'A' || l.group === 'B') expect(l.needs?.length).toBeGreaterThan(0);
		}
		expect(reasonOf(LINE.bread!, () => 3)).toContain('до 3 ломт. в день');
	});
});
