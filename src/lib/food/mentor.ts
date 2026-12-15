import type { DateStr } from '../dates.js';
import type { FoodTag } from '../redlines.js';
import type { Aim } from '#lib/food.js';

/**
 * The nutrition mentor's knowledge (owner 10.12.2026: «превратим эту аппликацию также в наставника питания… для сосудов
 * и от давления мне нужна соответствующая диета… для уменьшения сахара… не оставлять меня без выбора, или с худшим
 * спонтанным выбором»). Short rules with where they come from, swaps «вместо → лучше», the shopping list his doctor
 * gave (with Hebrew for the shelf), and what to pick when eating out. Plain data: the screens only show it.
 */

export interface AimInfo {
	label: string;
	rules: string[];
	swaps: { from: string; to: string; why: string }[];
	/** where the rules come from */
	source: string;
}

export const AIM_INFO: Record<Aim, AimInfo> = {
	bp: {
		label: 'Давление',
		rules: [
			'Соль — до 5 г в день (2 000 мг натрия). Больше всего её не в солонке, а в хлебе, сырах, колбасах, соленьях, соусах и готовых салатах.',
			'Калий — 3,5–4,7 г в день: овощи, фрукты, бобовые, картофель в кожуре, йогурт. Калий выводит натрий.',
			'Зелень и свёкла каждый день: нитраты из руколы, шпината, свёклы расширяют сосуды — минус несколько мм.',
			'Вкус без соли: лимон, сумах, чёрный перец, чеснок, зелень, оливковое масло. Заатар — только без «מלח» в составе.',
			'Каждый килограмм веса вниз — примерно −1 мм давления.',
			'Принимаете лекарства от давления, сберегающие калий, или есть болезнь почек — сколько калия, решает врач.'
		],
		swaps: [
			{ from: 'Соленья (חמוצים), оливки', to: 'свежий огурец, черри, перец с лимоном', why: 'в 100 г солений — до половины дневной соли' },
			{ from: 'Коттедж', to: 'גבינה לבנה 5% или טבורוג без соли', why: 'белок тот же, соли меньше' },
			{ from: 'Готовые салаты с майонезом, дипы', to: 'тхина из сырой (גולמית) с лимоном и водой', why: 'в готовых соли больше, чем кажется' },
			{ from: 'Колбаса, жёлтый сыр на бутерброд', to: 'яйцо, авокадо, белый сыр 5%', why: 'колбаса и сыры — главные источники соли после хлеба' },
			{ from: 'Солёные орехи и семечки (פיצוחים)', to: 'натуральные несолёные орехи, горсть', why: 'те же орехи без соли' },
			{ from: 'Бульонный кубик, соевый соус', to: 'зелень, чеснок, лимон, имбирь', why: 'ложка соевого — почти 1 г натрия' }
		],
		source: 'DASH (Национальные институты здоровья США), ВОЗ, Европейское общество гипертонии'
	},
	vessels: {
		label: 'Сосуды',
		rules: [
			'Средиземноморский стол: овощи, бобовые, рыба, оливковое масло, орехи. В исследовании PREDIMED — примерно на треть меньше инфарктов и инсультов.',
			'Насыщенные жиры — меньше 10% калорий: жирное мясо, колбасы, жёлтые сыры, сливочное масло, выпечка.',
			'Рыба 2 раза в неделю, лучше жирная: скумбрия, лосось, сардины — омега-3.',
			'Растворимая клетчатка снижает «плохой» холестерин: овёс, бобовые, яблоки, баклажан.',
			'Жиры — растительные: оливковое масло, авокадо, тхина, орехи горстью.',
			'Трансжиры — никогда: на этикетке «שומן צמחי מוקשה», маргарин, магазинная выпечка.'
		],
		swaps: [
			{ from: 'Сливочное масло', to: 'оливковое масло', why: 'насыщенный жир → полезный' },
			{ from: 'Колбаса, полуфабрикаты, шницель из пакета', to: 'курица, индейка или рыба своего приготовления', why: 'переработанное мясо — соль и насыщенные жиры' },
			{ from: 'Жёлтый сыр 28%', to: 'белый сыр 5% или сыр 9%', why: 'насыщенных жиров в разы меньше' },
			{ from: 'Красное мясо несколько раз в неделю', to: 'бобовые или рыба', why: 'белок без насыщенных жиров' },
			{ from: 'Печенье, выпечка к кофе', to: 'горсть орехов и фрукт', why: 'вместо трансжиров и сахара — клетчатка и полезные жиры' },
			{ from: 'Чипсы, במבה', to: 'эдамаме или попкорн без масла', why: 'меньше жира и соли, больше клетчатки' }
		],
		source: 'PREDIMED, Американская кардиологическая ассоциация, ВОЗ'
	},
	sugar: {
		label: 'Сахар',
		rules: [
			'Сахар добавленный — до 25 г в день (6 ложечек): с соками, сладкими йогуртами, соусами, выпечкой.',
			'Сначала овощи и белок, потом хлеб и крупы — сахар после еды поднимается меньше.',
			'Углеводы — цельные: бобовые, гречка, булгур, овёс, цельнозерновой хлеб вместо белого хлеба, риса и пасты.',
			'Фрукт — целиком, а не сок; сладкое — сразу после еды, не отдельно и не на ходу.',
			'10–15 минут ходьбы после еды заметно снижают сахар.',
			'Пьём воду, чай, газированную воду с лимоном — сладкие напитки дают больше всего лишнего сахара.'
		],
		swaps: [
			{ from: 'Сок', to: 'целый фрукт', why: 'та же сладость с клетчаткой — сахар медленнее' },
			{ from: 'Сладкий йогурт, מעדן', to: 'натуральный или греческий + ягоды', why: 'минус 10–15 г сахара' },
			{ from: 'Белый хлеб, пита', to: 'цельнозерновой хлеб, хлебцы', why: 'клетчатка замедляет сахар' },
			{ from: 'Белый рис, паста', to: 'булгур, гречка, киноа или рис пополам с чечевицей', why: 'медленные углеводы и больше белка' },
			{ from: 'Суфганийот, печенье к чаю', to: 'клементины, киви, финик с орехом', why: 'сладко, но с клетчаткой' },
			{ from: 'Сладкая газировка', to: 'газированная вода с лимоном и мятой', why: 'в банке — 35 г сахара' }
		],
		source: 'ВОЗ (свободный сахар до 10% калорий, лучше до 5%), Американская диабетическая ассоциация'
	}
};

export interface ShopItem {
	name: string;
	/** for the shelf */
	he: string;
	why?: string;
	/** the supermarket's section it is found in (`SHELVES`) */
	shelf?: Shelf;
}

/**
 * The supermarket's sections, in the order of a walk through it, with the Hebrew of the signs (owner 11.12.2026:
 * «раздели на разделы — овощи, молочные и т. д.»).
 */
export const SHELVES = [
	{ key: 'veg', title: 'Овощи и зелень', he: 'ירקות' },
	{ key: 'fruit', title: 'Фрукты и ягоды', he: 'פירות' },
	{ key: 'dairy', title: 'Яйца и молочное', he: 'מוצרי חלב וביצים' },
	{ key: 'meat', title: 'Мясо и птица', he: 'בשר ועוף' },
	{ key: 'fish', title: 'Рыба', he: 'דגים' },
	{ key: 'legume', title: 'Бобовые', he: 'קטניות' },
	{ key: 'grain', title: 'Крупы и хлеб', he: 'דגנים ולחם' },
	{ key: 'nut', title: 'Орехи и семена', he: 'אגוזים וזרעים' },
	{ key: 'taste', title: 'Масло, специи, соусы', he: 'שמנים ותבלינים' },
	{ key: 'drink', title: 'Напитки', he: 'משקאות' },
	{ key: 'sweet', title: 'Сладкое и снеки', he: 'מתוקים וחטיפים' },
	{ key: 'ready', title: 'Готовое', he: 'מוכן' },
	{ key: 'other', title: 'Другое', he: 'שונות' }
] as const;
export type Shelf = (typeof SHELVES)[number]['key'];
/** the doctor's list (10 minutes at most, much potassium and fibre, little salt), with a few for the vessels and sugar */
export const SHOP: { title: string; avoid?: true; items: ShopItem[] }[] = [
	{
		title: 'Овощи',
		items: [
			{ name: 'Огурцы, помидоры черри, перец', he: 'מלפפונים, עגבניות שרי, פלפל', why: 'основа салата', shelf: 'veg' },
			{ name: 'Рукола или бейби-шпинат в пакете', he: 'רוקט / תרד בייבי', why: 'уже помыты; нитраты для сосудов', shelf: 'veg' },
			{ name: 'Варёная свёкла в вакууме', he: 'סלק מבושל בוואקום', why: 'готова к еде; нитраты и калий', shelf: 'veg' },
			{ name: 'Кольраби или морковь', he: 'קולרבי / גזר', why: 'хрустящий перекус вместо сладкого', shelf: 'veg' },
			{ name: 'Замороженная брокколи', he: 'ברוקולי קפוא', why: '5 минут в микроволновке', shelf: 'veg' }
		]
	},
	{
		title: 'Фрукты',
		items: [{ name: 'Клементины, киви, бананы', he: 'קלמנטינות, קיווי, בננות', why: 'десерт вместо суфганийот', shelf: 'fruit' }]
	},
	{
		title: 'Белок',
		items: [
			{ name: 'Яйца', he: 'ביצים', shelf: 'dairy' },
			{ name: 'Белый сыр 5% или творог', he: 'גבינה לבנה 5% / טבורוג', why: 'вместо коттеджа: соли меньше', shelf: 'dairy' },
			{ name: 'Сардины или скумбрия в банке', he: 'סרדינים / מקרל', why: 'омега-3 для сосудов', shelf: 'fish' },
			{ name: 'Нут, чечевица в банке', he: 'חומוס / עדשים בקופסה', why: 'промыть — уйдёт соль; для сахара', shelf: 'legume' }
		]
	},
	{
		title: 'Крупы',
		items: [
			{ name: 'Овсяные хлопья', he: 'שיבולת שועל', why: 'холестерин и сахар', shelf: 'grain' },
			{ name: 'Булгур, гречка', he: 'בורגול / כוסמת', why: 'вместо белого риса', shelf: 'grain' }
		]
	},
	{
		title: 'Вкус без соли',
		items: [
			{ name: 'Лимоны', he: 'לימון', shelf: 'taste' },
			{ name: 'Сумах', he: 'סומק', shelf: 'taste' },
			{ name: 'Чёрный перец', he: 'פלפל שחור', shelf: 'taste' },
			{ name: 'Оливковое масло', he: 'שמן זית', shelf: 'taste' },
			{ name: 'Заатар без соли', he: 'זעתר', why: 'проверь, нет ли «מלח» в составе', shelf: 'taste' },
			{ name: 'Натуральные орехи', he: 'אגוזים טבעיים', why: 'не жареные и не солёные', shelf: 'nut' }
		]
	},
	{
		title: 'Не брать',
		avoid: true,
		items: [
			{ name: 'Соленья', he: 'חמוצים' },
			{ name: 'Оливки', he: 'זיתים' },
			{ name: 'Готовые салаты с майонезом и дипы', he: 'סלטים במיונז, ממרחים', why: 'соли больше, чем кажется' },
			{ name: 'Колбасы', he: 'נקניקים' },
			{ name: 'Жареные солёные орехи и семечки', he: 'פיצוחים קלויים' },
			{ name: 'Сладкие напитки и соки', he: 'משקאות ממותקים, מיצים' }
		]
	}
];

export interface Place {
	name: string;
	better: string;
	careful: string;
	tip: string;
}
/** out of the house: what to pick where */
export const PLACES: Place[] = [
	{
		name: 'Хумусия',
		better: 'хумус с нутом или фулем, тхина, салат, половина питы',
		careful: 'соленья и маслины на столе, вторая пита',
		tip: 'Сначала салат, пита — одна.'
	},
	{
		name: 'Шаурма, фалафель',
		better: 'шаурма из курицы в тарелке (בצלחת) с салатом и тхиной; фалафель — в половине питы',
		careful: 'лафа (это две питы), картошка внутри, амба и соленья — соль',
		tip: 'Попроси «בלי צ׳יפס» и побольше салата.'
	},
	{
		name: 'Суши',
		better: 'сашими, роллы с лососем или тунцом, салат из водорослей, эдамаме',
		careful: 'темпура, сливочный сыр, соевый соус',
		tip: 'Соевый — макать краем, не поливать; лучше низкосолевой.'
	},
	{
		name: 'Пицца',
		better: 'тонкое тесто, овощи; два куска и салат',
		careful: 'двойной сыр, колбаски, оливки, анчоусы',
		tip: 'Салат — первым, тогда хватит двух кусков.'
	},
	{
		name: 'Бургер',
		better: 'обычный бургер без двойного сыра, салат вместо картошки',
		careful: 'бекон, соусы, фри, сладкая газировка',
		tip: 'Вода или содовая вместо колы.'
	},
	{
		name: 'Кафе, завтрак',
		better: 'шакшука, омлет с овощами, салат, цельнозерновой хлеб',
		careful: 'круассаны, выпечка, сладкие напитки, тарелка сыров',
		tip: 'Кофе — без сиропа.'
	},
	{
		name: 'В гостях, праздник',
		better: 'начать с салата и белка; одна порция сладкого — после еды',
		careful: 'суфганийот (300–400 ккал), латкес в масле, солёные закуски',
		tip: 'Сладкое — сидя и после еды, а не на ходу.'
	}
];

// ── the shopping list made of his own food (owner 11.12.2026) ───────────────────────────────────────────────────────
/*
 * «Из того, что я кушаю, собери мне более полезный и полный список продуктов, раздели на разделы… в соответствии с
 * картиной мира, историей и необходимостью». History — what he ate in 4 weeks and his favourites; need — what the last
 * two weeks lacked on average; the picture — the doctor's list, the swaps «вместо → лучше» and what not to take.
 */
export interface ShopRow {
	key: string;
	name: string;
	he: string | null;
	shelf: Shelf;
	/** plan — the program's week needs it; mine — he eats it; need — closes what the weeks lacked; base — the doctor's list */
	kind: 'plan' | 'mine' | 'need' | 'base';
	why: string;
	star?: boolean;
	/** mine: the days it was eaten */
	days?: number;
	/** the red lines (A–C) of a food he keeps by choice: ⛔ with the reason */
	lines?: FoodTag[];	/** Spec 015, step 5: what the program's plan needs of it until the next trip — merged into his own row if he has one */
	plan?: ShopNeed;
}
export interface ShopNeed {
	/** «2 уп. по 250 г», «5 шт», «600 г» */
	amount: string;
	/** the dishes it is for */
	dishes: string[];
	/** what to look at on the shelf */
	look: string | null;
}
export interface ShopSwap {
	name: string;
	to: string;
	why: string;
	/** days it was eaten in the window */
	days: number;
	/** the red lines that sent it here */
	lines?: FoodTag[];
}
export interface ShopGap {
	text: string;
	/** % of the norm or of the aim */
	pct: number;
}
export interface ShopPlan {
	/** the days of the history read, and how many of them had records */
	window: number;
	logged: number;
	shelves: { key: Shelf; title: string; he: string; rows: ShopRow[] }[];
	swaps: ShopSwap[];
	gaps: ShopGap[];
	/** the program's days the list buys for: until the day before the next big trip; fresh food (vegetables, fruit,
	 * fish) until the day before the fresh top-up, if that is sooner. null — no plan in the window */
	planWindow: { from: DateStr; to: DateStr; freshTo: DateStr } | null;
}

/** Spec 015, «Правила этикетки» */
export const LABEL_RULES = [
	'Красная этикетка (סמל אדום) «עתיר נתרן», «עתיר סוכר» или «עתיר שומן רווי» — не брать. Зелёная (סמל ירוק) — хороший знак.',
	'Натрий на 100 г: до 120 мг — мало, больше 600 мг — много.',
	'Сахара (סוכר) нет в первых трёх строках состава.'
];
