import type { Shelf } from '../../food/mentor.js';

/**
 * Spec 015, step 5: what the program's dishes are bought as. A dish's food is eaten cooked (rice, chicken) or mixed
 * (an Israeli salad); on the shelf it is dry, raw, in a can, in a pack. Each food of a dish → what to buy, how much of
 * it per gram eaten, and how it is sold: a pack of so many grams, pieces, or by weight. With the Hebrew of the shelf and
 * what to look at (the spec's «Базовые продукты»). General data, nothing personal.
 */
export interface Buy {
	name: string;
	he: string;
	shelf: Shelf;
	/** sold in packs of so many grams (ml) */
	pack?: number;
	packWord?: string;
	/** sold by the piece, so many grams each (a pack of `perPack` pieces, if any) */
	piece?: number;
	perPack?: number;
	/** what to look at on the shelf */
	look?: string;
}

export const BUY: Record<string, Buy> = {
	gvina: { name: 'Гвина лавана 5%', he: 'גבינה לבנה 5%', shelf: 'dairy', pack: 250, packWord: 'уп.', look: 'вместо коттеджа; без סמל אדום' },
	tvorog: { name: 'Тбурог 5% без соли', he: 'טבורוג 5% ללא תוספת מלח', shelf: 'dairy', pack: 250, packWord: 'уп.', look: 'без סמל אדום' },
	yogurt: { name: 'Греческий йогурт 0%', he: 'יוגורט יווני 0%', shelf: 'dairy', pack: 500, packWord: 'уп.', look: 'без сахара и вкусов' },
	milk: { name: 'Молоко 1%', he: 'חלב 1%', shelf: 'dairy', pack: 1000, packWord: 'л' },
	eggs: { name: 'Яйца', he: 'ביצים', shelf: 'dairy', piece: 50, perPack: 12 },
	tofu: { name: 'Тофу', he: 'טופו', shelf: 'legume', pack: 300, packWord: 'уп.' },
	bread: { name: 'Цельнозерновой хлеб', he: 'לחם מלא 100%', shelf: 'grain', pack: 750, packWord: 'буханка', look: '«100% קמח מלא» первым в составе' },
	oats: { name: 'Овсяные хлопья', he: 'שיבולת שועל', shelf: 'grain', pack: 500, packWord: 'уп.', look: 'без сахара и добавок' },
	bulgur: { name: 'Бургуль', he: 'בורגול', shelf: 'grain', pack: 500, packWord: 'уп.' },
	rice: { name: 'Бурый рис', he: 'אורז מלא', shelf: 'grain', pack: 1000, packWord: 'уп.' },
	quinoa: { name: 'Киноа', he: 'קינואה', shelf: 'grain', pack: 500, packWord: 'уп.' },
	lentils: { name: 'Чечевица', he: 'עדשים', shelf: 'legume', pack: 500, packWord: 'уп.' },
	chickpeas: { name: 'Нут в банке', he: 'גרגרי חומוס בשימורים', shelf: 'legume', piece: 240, look: '«ללא תוספת מלח» или промыть' },
	redBeans: { name: 'Красная фасоль в банке', he: 'שעועית אדומה בשימורים', shelf: 'legume', piece: 240, look: '«ללא תוספת מלח» или промыть' },
	whiteBeans: { name: 'Белая фасоль в банке', he: 'שעועית לבנה בשימורים', shelf: 'legume', piece: 240, look: '«ללא תוספת מלח» или промыть' },
	hummus: { name: 'Хумус', he: 'חומוס', shelf: 'legume', pack: 400, packWord: 'уп.', look: 'меньше натрия на 100 г' },
	edamame: { name: 'Эдамаме замороженные', he: 'אדממה קפוא', shelf: 'legume', pack: 400, packWord: 'уп.', look: 'без соли' },
	tuna: { name: 'Тунец в воде', he: 'טונה במים', shelf: 'fish', piece: 112, look: '«מופחת נתרן»' },
	salmon: { name: 'Лосось или форель', he: 'סלמון / טרוטה', shelf: 'fish', look: 'без маринада и копчения' },
	denis: { name: 'Денис или ламбрак', he: 'דניס / לברק', shelf: 'fish', look: 'без маринада и копчения' },
	chicken: { name: 'Куриная грудка', he: 'חזה עוף', shelf: 'meat', look: 'без маринада, не «ממולא»' },
	thighs: { name: 'Куриные бёдра без кожи', he: 'פרגית', shelf: 'meat', look: 'без маринада' },
	turkey: { name: 'Грудка индейки', he: 'חזה הודו', shelf: 'meat', look: 'без маринада' },
	turkeyMince: { name: 'Фарш индейки', he: 'בשר הודו טחון', shelf: 'meat', pack: 500, packWord: 'уп.', look: 'без добавок' },
	walnuts: { name: 'Грецкие орехи', he: 'אגוזי מלך', shelf: 'nut', pack: 200, packWord: 'уп.', look: 'без соли, не жареные' },
	almonds: { name: 'Миндаль', he: 'שקדים טבעיים', shelf: 'nut', pack: 200, packWord: 'уп.', look: 'без соли, не жареный' },
	flax: { name: 'Молотый лён', he: 'זרעי פשתן טחונים', shelf: 'nut', pack: 250, packWord: 'уп.' },
	oil: { name: 'Оливковое масло', he: 'שמן זית כתית מעולה', shelf: 'taste', pack: 750, packWord: 'бут.' },
	berries: { name: 'Ягоды замороженные', he: 'פירות יער קפואים', shelf: 'fruit', pack: 500, packWord: 'уп.', look: 'без сахара' },
	apples: { name: 'Яблоки или груши', he: 'תפוחים / אגסים', shelf: 'fruit', piece: 150 },
	bananas: { name: 'Бананы', he: 'בננות', shelf: 'fruit', piece: 120 },
	oranges: { name: 'Апельсины или мандарины', he: 'תפוזים / קלמנטינות', shelf: 'fruit', piece: 130 },
	cucumbers: { name: 'Огурцы', he: 'מלפפונים', shelf: 'veg', piece: 100 },
	tomatoes: { name: 'Помидоры', he: 'עגבניות', shelf: 'veg', piece: 120 },
	peppers: { name: 'Перец', he: 'פלפלים', shelf: 'veg', piece: 150 },
	onions: { name: 'Лук', he: 'בצל', shelf: 'veg', piece: 100 },
	carrots: { name: 'Морковь', he: 'גזר', shelf: 'veg', piece: 80 },
	zucchini: { name: 'Кабачки', he: 'קישואים', shelf: 'veg', piece: 200 },
	spinach: { name: 'Шпинат', he: 'תרד', shelf: 'veg', pack: 200, packWord: 'пакет' },
	sweetPotato: { name: 'Батат', he: 'בטטה', shelf: 'veg', piece: 250 },
	stewVeg: { name: 'Овощи для тушения и гриля: брокколи, баклажан, кабачок, перец', he: 'ירקות לבישול ולגריל', shelf: 'veg' }
};

/**
 * Each food of the dishes (by its catalog ref) → what is bought, grams bought per gram eaten: dry grain swells ~2.5
 * times, meat and fish lose ~20–25% cooking, the whites of two eggs come with the eggs; a salad is its vegetables.
 */
export const BOUGHT_AS: Record<string, [buy: keyof typeof BUY, per: number][]> = {
	'moh:532': [['gvina', 1]],
	'moh:520': [['tvorog', 1]],
	'moh:9691': [['denis', 1.25]],
	'moh:1026': [['turkeyMince', 1.25]],
	'usda:172688': [['bread', 1]],
	'usda:168409': [['cucumbers', 1]],
	'usda:170457': [['tomatoes', 1]],
	'usda:170108': [['peppers', 1]],
	'usda:169705': [['oats', 1]],
	'usda:170872': [['milk', 1]],
	'usda:170894': [['yogurt', 1]],
	'usda:171711': [['berries', 1]],
	'usda:170187': [['walnuts', 1]],
	'usda:171287': [['eggs', 1]],
	// a white is ~33 g of an egg of ~50
	'usda:172183': [['eggs', 1.5]],
	'usda:168462': [['spinach', 1]],
	'usda:170000': [['onions', 1]],
	'usda:171413': [['oil', 1]],
	'usda:171688': [['apples', 1]],
	'usda:169414': [['flax', 1]],
	'usda:173944': [['bananas', 1]],
	'usda:171477': [['chicken', 1.3]],
	'mix:168409-170457-170108-170000': [
		['cucumbers', 0.4],
		['tomatoes', 0.4],
		['peppers', 0.1],
		['onions', 0.1]
	],
	'usda:170287': [['bulgur', 0.4]],
	'usda:175168': [['salmon', 1.2]],
	'mix:169292-170394-170110-169229': [['stewVeg', 1.1]],
	'usda:169704': [['rice', 0.4]],
	'usda:173757': [['chickpeas', 1]],
	'usda:171496': [['turkey', 1.3]],
	'usda:168917': [['quinoa', 0.37]],
	'usda:173709': [['tuna', 1]],
	'usda:168483': [['sweetPotato', 1.1]],
	'usda:172421': [['lentils', 0.4]],
	'usda:170393': [['carrots', 1]],
	'usda:172388': [['thighs', 1.3]],
	'usda:175194': [['redBeans', 1]],
	'usda:169291': [['zucchini', 1]],
	'usda:175203': [['whiteBeans', 1]],
	'usda:172475': [['tofu', 1]],
	'usda:170567': [['almonds', 1]],
	'usda:174289': [['hummus', 1]],
	'usda:169097': [['oranges', 1]],
	'usda:168411': [['edamame', 1]]
};

/** how much to take: packs, pieces, or the weight rounded up to 100 g */
export function amountOf(b: Buy, grams: number): { text: string; count: number | null } {
	if (b.piece) {
		const n = Math.ceil(grams / b.piece - 0.15);
		if (b.perPack) {
			const p = Math.ceil(n / b.perPack);
			return { text: `${p} уп. по ${b.perPack} шт · нужно ${n}`, count: p };
		}
		return { text: `${Math.max(1, n)} ${b.shelf === 'fish' || b.shelf === 'legume' ? 'банк.' : 'шт'}`, count: Math.max(1, n) };
	}
	if (b.pack) {
		const p = Math.max(1, Math.ceil(grams / b.pack - 0.1));
		const size = b.pack >= 1000 ? `${b.pack / 1000} ${b.packWord === 'л' ? 'л' : 'кг'}` : `${b.pack} г`;
		return { text: b.packWord === 'л' ? `${p} л` : `${p} ${b.packWord} по ${size}`, count: p };
	}
	const g = Math.max(100, Math.ceil(grams / 100) * 100);
	return { text: g >= 1000 ? `${String(g / 1000).replace('.', ',')} кг` : `${g} г`, count: null };
}
