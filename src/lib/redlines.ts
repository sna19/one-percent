import type { ConditionFlag, HealthProfile, MedFlag } from './health.js';
import { norm } from './norm.js';

/**
 * Spec 014 «Программа питания», step 2 (14.12.2026): the red lines. A food gets tags by its name (Russian, Hebrew,
 * English) and its everyday group; the owner can add or take a tag off a food by hand. A tag with a red line shows ⛔
 * and a short reason — never a ban, never red: the food is written as always, the app only reminds why (Spec 013).
 * The texts here are general — no person's numbers; which lines of groups A and B show is decided by the health
 * profile's flags, kept only in the database.
 */

export type FoodTag =
	// A — because of a medicine
	| 'potassium_salt'
	| 'licorice'
	| 'herbal'
	| 'grapefruit'
	// B — because of the tests
	| 'iron_supplement'
	| 'juice'
	| 'sugary_drink'
	| 'beer'
	| 'organ_meat'
	// C — not to buy and not to keep at home
	| 'processed_meat'
	| 'pickled'
	| 'salty_fish'
	| 'stock'
	| 'sauce'
	| 'refined_flour'
	| 'salty_snack'
	| 'fried'
	| 'fatty_cheese'
	// D — allowed, by a limit (the limits are in the registry)
	| 'bread'
	| 'dried_fruit'
	| 'red_meat'
	| 'egg'
	| 'nuts'
	| 'coffee'
	| 'tahini'
	| 'alcohol'
	// no line: what the week's plan counts (legumes, oily fish, whole grain)
	| 'legume'
	| 'oily_fish'
	| 'whole_grain';

/** ⛔ in its text form: the emoji is red on a phone, the mark is to stay neutral (Spec 013) */
export const STOP = '\u26D4\uFE0E';

export type LineGroup = 'A' | 'B' | 'C' | 'D';
export const LINE_GROUPS: Record<LineGroup, string> = {
	A: 'Из-за лекарства',
	B: 'Из-за анализов',
	C: 'Не покупать и не держать дома',
	D: 'Можно, но по лимиту'
};

export interface RedLine {
	tag: FoodTag;
	group: LineGroup;
	/** what it is, short: the chip's word */
	title: string;
	/** why, in one or two sentences; «{n}» is the registry's limit */
	reason: string;
	/** groups A and B: shown only when the profile has one of these flags */
	needs?: (MedFlag | ConditionFlag)[];
	/** what to take instead — the shopping list's «Заменить» */
	instead?: string;
	/** group D: the registry key of the limit and its unit */
	limit?: { key: string; unit: string; per: 'день' | 'неделю' | 'выход' };
}

const BP_MED: MedFlag[] = ['k_retaining'];
export const RED_LINES: RedLine[] = [
	{ tag: 'potassium_salt', group: 'A', title: 'Соль с калием', reason: 'Заменитель соли на калии и калиевые добавки: лекарство от давления, которое задерживает калий, поднимает его в крови. Только с врачом.', needs: BP_MED, instead: 'специи и травы без соли' },
	{ tag: 'licorice', group: 'A', title: 'Лакрица', reason: 'Лакрица и солодка в любом виде, включая чаи, поднимают давление и сбивают калий.', needs: [...BP_MED, 'bp'], instead: 'другой чай' },
	{ tag: 'herbal', group: 'A', title: 'Травы', reason: 'Зверобой, женьшень, йохимбе, «энергетические» сборы: давление и взаимодействие с лекарствами. Спросить врача или фармацевта.', needs: [...BP_MED, 'bp'], instead: 'обычный чай' },
	{ tag: 'grapefruit', group: 'A', title: 'Грейпфрут', reason: 'Грейпфрут и помело усиливают действие некоторых лекарств от давления и холестерина — не регулярно.', needs: ['grapefruit'], instead: 'апельсин, мандарин' },
	{ tag: 'iron_supplement', group: 'B', title: 'Железо', reason: 'Добавки железа и мультивитамины с железом: ферритин и насыщение трансферрина растут. Только по врачу.', needs: ['iron'], instead: 'только по врачу' },
	{ tag: 'juice', group: 'B', title: 'Сок', reason: 'Сок, даже натуральный, — сахар без клетчатки: триглицериды, печень, мочевая кислота. Лучше целый фрукт.', needs: ['lipids', 'liver', 'uric', 'sugar'], instead: 'целый фрукт' },
	{ tag: 'sugary_drink', group: 'B', title: 'Сладкий напиток', reason: 'Сладкие напитки и энергетики: триглицериды, печень, мочевая кислота. Вода, газированная вода, чай, кофе.', needs: ['lipids', 'liver', 'uric', 'sugar'], instead: 'вода, газированная вода' },
	{ tag: 'beer', group: 'B', title: 'Пиво', reason: 'Пиво — худший напиток для мочевой кислоты и триглицеридов: только как запланированное исключение по лимиту алкоголя.', needs: ['uric', 'lipids', 'liver'], instead: 'газированная вода с лимоном' },
	{ tag: 'organ_meat', group: 'B', title: 'Субпродукты', reason: 'Печень, почки, сердечки: мочевая кислота и железо.', needs: ['uric', 'iron'], instead: 'курица, рыба' },
	{ tag: 'processed_meat', group: 'C', title: 'Колбасы', reason: 'Колбасы, сосиски и нарезки: много соли и насыщенных жиров.', instead: 'курица или индейка, запечённая дома' },
	{ tag: 'pickled', group: 'C', title: 'Соленья', reason: 'Соленья, маринады, оливки: почти вся их соль — лишняя для давления.', instead: 'свежие овощи' },
	{ tag: 'salty_fish', group: 'C', title: 'Солёная рыба', reason: 'Солёная и копчёная рыба: очень много соли. Рыба — свежая или замороженная.', instead: 'свежая или замороженная рыба' },
	{ tag: 'stock', group: 'C', title: 'Бульонный кубик', reason: 'Бульонные кубики, порошки супа, лапша быстрого приготовления: почти чистая соль.', instead: 'специи, зелень, чеснок' },
	{ tag: 'sauce', group: 'C', title: 'Готовый соус', reason: 'Обычный соевый соус, кетчуп, майонез, готовые соусы: соль, сахар, жир. Вкус — лимон, чеснок, зелень, специи.', instead: 'лимон, чеснок, тхина, специи' },
	{ tag: 'refined_flour', group: 'C', title: 'Белая мука', reason: 'Белый хлеб, булки, выпечка, бурекасы, торты, печенье: быстрые углеводы, соль и жир.', instead: 'цельнозерновой хлеб' },
	{ tag: 'salty_snack', group: 'C', title: 'Солёный снек', reason: 'Чипсы, бисли, солёные орехи и семечки: соль и жир, которые не насыщают.', instead: 'несолёные орехи, 30 г' },
	{ tag: 'fried', group: 'C', title: 'Жареное', reason: 'Фастфуд и жареное — шницель, фалафель, картофель фри: жир и соль. Пицца — только по сценарию «Выход».', instead: 'запечённое или тушёное' },
	{ tag: 'fatty_cheese', group: 'C', title: 'Жирный сыр', reason: 'Жирные и солёные сыры (жёлтый 28%, фета, бульгарит), сливки, сливочное масло: насыщенные жиры и соль. Брать 5–9%.', instead: 'сыр 5–9%' },
	{ tag: 'bread', group: 'D', title: 'Хлеб', reason: 'Хлеб — до {n} в день, цельнозерновой: хлеб — главный источник соли и триггер.', limit: { key: 'food.bread', unit: 'ломт.', per: 'день' } },
	{ tag: 'dried_fruit', group: 'D', title: 'Сухофрукты', reason: 'Финики и сухофрукты — до {n} в день: сахар плотный.', limit: { key: 'food.dried_fruit', unit: 'г', per: 'день' } },
	{ tag: 'red_meat', group: 'D', title: 'Красное мясо', reason: 'Красное мясо — до {n} в неделю: насыщенные жиры и мочевая кислота.', limit: { key: 'food.red_meat', unit: 'раз', per: 'неделю' } },
	{ tag: 'egg', group: 'D', title: 'Яйца', reason: 'Яйца — до {n} в день.', limit: { key: 'food.eggs', unit: 'шт', per: 'день' } },
	{ tag: 'nuts', group: 'D', title: 'Орехи', reason: 'Несолёные орехи — {n} в день: полезные жиры, но калорийные.', limit: { key: 'food.nuts', unit: 'г', per: 'день' } },
	{ tag: 'coffee', group: 'D', title: 'Кофе', reason: 'Кофе — до {n} в день, последняя до 16:00: давление и сон.', limit: { key: 'food.coffee', unit: 'чаш.', per: 'день' } },
	{ tag: 'tahini', group: 'D', title: 'Тхина, хумус', reason: 'Тхина и хумус — до {n} в день; в покупном хумусе много соли.', limit: { key: 'food.tahini', unit: 'ст. л.', per: 'день' } },
	{ tag: 'alcohol', group: 'D', title: 'Алкоголь', reason: 'Алкоголь — 0 в будни и до {n} за выход: триглицериды, мочевая кислота, давление.', limit: { key: 'food.alcohol', unit: 'порц.', per: 'выход' } }
];
export const LINE = Object.fromEntries(RED_LINES.map((l) => [l.tag, l])) as Partial<Record<FoodTag, RedLine>>;
const ORDER = Object.fromEntries(RED_LINES.map((l, i) => [l.tag, i])) as Record<string, number>;

/** a line's reason with its limit filled in: «Хлеб — до 2 ломт. в день…» */
export const reasonOf = (l: RedLine, num: (key: string) => number) => (l.limit ? l.reason.replace('{n}', `${num(l.limit.key)} ${l.limit.unit}`) : l.reason);

/**
 * How a tag is found by name. A word-start match on the normalised words (name, other names, Hebrew, English):
 * «колбас» finds «колбаса», «колбасы». A trailing «=» wants the whole word («печень=» is not «печенье»), «+» joins
 * parts that must all be there, in any order.
 */
interface Rule {
	tag: FoodTag;
	words: string[];
	/** not when any of these is there: «оливковое масло» is not an olive */
	not?: string[];
	/** the everyday groups that carry the tag whatever the name */
	groups?: string[];
}
const LOW_SALT = ['пониженн', 'сниженн', 'мало соли', 'без соли', 'מופחת נתרן', 'דל נתרן', 'low sodium', 'reduced sodium', 'no salt', 'unsalted', 'without salt'];
const RULES: Rule[] = [
	{ tag: 'potassium_salt', words: ['соль с калием', 'соль калиев', 'калиевая соль', 'заменитель соли', 'заменители соли', 'мало натриевая соль', 'малонатриев', 'добавка калия', 'калий в таблет', 'מלח דל נתרן', 'מלח מופחת נתרן', 'מלח אשלגן', 'תחליף מלח', 'תוסף אשלגן', 'salt substitute', 'potassium chloride', 'potassium supplement'] },
	{ tag: 'licorice', words: ['лакриц', 'солодк', 'שוש=', 'ליקוריץ', 'licorice', 'liquorice'] },
	{ tag: 'herbal', words: ['зверобо', 'женьшен', 'йохимб', 'энергетический сбор', 'гинсенг', 'גינסנג', 'היפריקום', 'ginseng', 'yohimbe', 'st johns wort'] },
	{ tag: 'grapefruit', words: ['грейпфрут', 'помело', 'אשכולית', 'פומלה', 'פומלית', 'grapefruit', 'pomelo', 'pummelo'] },
	{ tag: 'iron_supplement', words: ['добавка железа', 'железо в таблет', 'препарат железа', 'мультивитамин', 'תוסף ברזל', 'מולטי ויטמינ', 'מולטיויטמינ', 'iron supplement', 'multivitamin', 'ferrous'] },
	{ tag: 'juice', words: ['сок', 'нектар=', 'смузи', 'מיץ', 'נקטר=', 'סמוטי', 'juice', 'nectar=', 'smoothie'], not: ['лимонн', 'сок лимон', 'сок лайм', 'מיצ לימונ', 'lemon juice', 'lime juice', 'juice concentrate'] },
	{ tag: 'sugary_drink', words: ['кола', 'газировк', 'лимонад', 'энергетик', 'спрайт', 'фанта', 'холодный чай', 'קולה', 'ספרייט', 'פאנטה', 'משקה ממותק', 'משקה אנרגיה', 'משקה קל', 'שתייה מתוקה', 'cola', 'soft drink', 'energy drink', 'lemonade', 'carbonated beverage', 'iced tea'], not: ['диет', 'зеро', 'без сахара', 'דיאט', 'זירו', 'ללא סוכר', 'דל קלוריות', 'diet', 'zero', 'sugar free', 'low calorie'] },
	{ tag: 'beer', words: ['пиво', 'пива=', 'בירה', 'beer=', 'beers='], not: ['безалкогольн', 'נטול אלכוהול', 'שמרי', 'non alcoholic', 'root beer'] },
	{ tag: 'organ_meat', words: ['печень=', 'печени=', 'печеночн', 'печенк', 'почки=', 'сердечк', 'субпродукт', 'כבד=', 'כבדי=', 'לבבות עופ', 'לבבות עוף', 'כליות', 'variety meats', 'giblets', 'liver='] },
	{ tag: 'processed_meat', words: ['колбас', 'сосиск', 'сардельк', 'салями', 'ветчин', 'бекон', 'пастрам', 'карбонад', 'буженин', 'индейка копчен', 'копченая индейк', 'хот дог', 'נקניק', 'פסטרמה', 'סלמי', 'קבנוס', 'בייקונ', 'sausage', 'salami', 'bologna', 'frankfurter', 'hot dog', 'bacon', 'pastrami', 'pepperoni', 'luncheon meat', 'ham=', 'bratwurst', 'chorizo', 'kielbasa', 'liverwurst'] },
	{ tag: 'pickled', words: ['соленые огурц', 'огурцы солен', 'огурец солен', 'огурцы маринов', 'маринован', 'соленья', 'квашен', 'оливк', 'маслин', 'חמוצים=', 'מלפפון חמוצ', 'מלפפונים חמוצים', 'כבוש', 'זית', 'pickle', 'olive', 'sauerkraut'], not: ['масло', 'оливковое', 'שמנ זית', 'שמן', 'olive oil', 'oil'] },
	{ tag: 'salty_fish', words: ['сельдь', 'сельди=', 'селедк', 'соленая рыба', 'рыба соленая', 'копченая рыба', 'рыба копченая', 'копченый лосос', 'лосось копчен', 'слабосолен', 'скумбрия копчен', 'копченая скумбр', 'тарань', 'вобл', 'икра=', 'הרינג', 'דג מלוח', 'דגים מלוחים', 'מליח', 'דג מעושנ', 'סלמונ מעושנ', 'מקרל מעושנ', 'herring', 'smoked salmon', 'lox=', 'salted fish', 'anchov', 'kipper', 'caviar', 'fish smoked', 'salmon smoked'], not: ['кабачков', 'баклажан'] },
	{ tag: 'stock', words: ['бульонный кубик', 'бульонные кубики', 'кубик бульон', 'бульонный порошок', 'сухой бульон', 'суп быстрого', 'лапша быстрого', 'доширак', 'אבקת מרק', 'קוביות מרק', 'קוביית מרק', 'מרק נמס', 'מרק אינסטנט', 'אטריות אינסטנט', 'bouillon', 'stock cube', 'soup mix', 'dry soup', 'instant soup', 'instant noodles', 'ramen noodle'] },
	{ tag: 'sauce', words: ['соевый соус', 'соус соевый', 'кетчуп', 'майонез', 'готовый соус', 'соус барбекю', 'соус терияки', 'רוטב סויה', 'קטשופ', 'מיונז', 'רוטב ברביקיו', 'רוטב טריאקי', 'רוטב צילי מתוק', 'soy sauce', 'ketchup', 'catsup', 'mayonnaise', 'barbecue sauce', 'teriyaki'], not: LOW_SALT },
	{ tag: 'refined_flour', words: ['хлеб белый', 'белый хлеб', 'батон=', 'батона=', 'багет', 'булк', 'булочк', 'бублик', 'бейгл', 'халла', 'хала=', 'лаваш', 'пита=', 'круассан', 'бурекас', 'выпечк', 'пирожк', 'пирожн', 'пончик', 'суфгани', 'торт=', 'торты=', 'кекс', 'печенье', 'вафл', 'крекер', 'тортилья пшенич', 'לחם לבנ', 'לחמניה', 'לחמנייה', 'לחמניות', 'באגט', 'בייגל', 'חלה=', 'לאפה', 'פיתה', 'קרואסונ', 'בורקס', 'מאפה', 'מאפינ', 'סופגני', 'עוגה', 'עוגת', 'עוגיות', 'עוגייה', 'עוגיה', 'ופל', 'רוגלך', 'קרקר', 'bread white', 'white bread', 'rolls=', 'roll=', 'bagel', 'croissant', 'pastry', 'pastries', 'danish', 'doughnut', 'cake=', 'cakes=', 'cookie', 'waffle', 'cracker', 'muffin', 'pie=', 'bun=', 'buns='], not: ['цельнозерн', 'ржан', 'מלא=', 'מלאה', 'כוסמינ מלא', 'whole wheat', 'whole grain', 'rye', 'rice cake'] },
	{ tag: 'salty_snack', words: ['чипс', 'бисли', 'крендельк', 'соленые орех', 'орехи солен', 'соленый арахис', 'арахис солен', 'семечки', 'ביסלי', 'ציפס', 'בייגלה', 'פיצוחים', 'גרעינים', 'אגוזים מלוחים', 'בוטנים מלוחים', 'שקדים מלוחים', 'potato chips', 'chips=', 'pretzel', 'salted nuts', 'nuts+with salt added', 'peanuts+with salt added', 'seeds+with salt added'], not: [...LOW_SALT, 'chocolate', 'шоколад'] },
	{ tag: 'fried', words: ['шницел', 'фалафел', 'картофель фри', 'фри=', 'наггетс', 'фастфуд', 'бургер', 'гамбургер', 'во фритюре', 'в кляре', 'пицц', 'פלאפל', 'שניצל', 'נאגטס', 'המבורגר', 'מטוגנ', 'פיצה', 'french fries', 'fried', 'nuggets', 'hamburger', 'fast food', 'breaded', 'pizza'], not: ['stir', 'pan fried', 'egg=', 'eggs=', 'яичниц', 'булочк', 'bun=', 'buns='] },
	{ tag: 'fatty_cheese', words: ['желтый сыр', 'сыр желтый', 'твердый сыр', 'фета', 'брынз', 'бульгарит', 'сливки', 'сливочное масло', 'масло сливочное', 'чеддер', 'гауда', 'эмек', 'גבינה צהובה', 'צהובה', 'בולגרית', 'פטה', 'חמאה', 'שמנת מתוקה', 'שמנת לבישול', 'עמק', 'גאודה', 'feta', 'cheddar', 'gouda', 'cream=', 'butter='], not: ['5%', '9%', 'лайт', 'light', 'לייט', 'peanut', 'ice cream', 'sour', 'сметан', 'butter beans', 'cocoa butter', 'shea', 'potato', 'картоф', 'sesame', 'тхин', 'cookie', 'печенье', 'croissant', 'круассан', 'cracker', 'крекер', 'almond'] },
	{ tag: 'bread', words: ['хлеб', 'хлебц', 'пита=', 'лаваш', 'тост=', 'тосты=', 'לחם', 'פיתה', 'לאפה', 'טוסט', 'bread', 'pita', 'toast='], not: ['хлебная крошк', 'פירורי לחם', 'crumbs', 'breaded'] },
	{ tag: 'dried_fruit', words: ['финик', 'сухофрукт', 'изюм', 'курага', 'чернослив', 'инжир сушен', 'сушеный инжир', 'сушеные абрикос', 'фрукты сушен', 'תמר', 'צימוק', 'משמש מיובש', 'שזיף מיובש', 'פירות יבשים', 'פרי מיובש', 'dates=', 'raisin', 'prune', 'apricots dried', 'figs dried', 'dried fruit', 'fruit dried'], not: ['תמרהינדי', 'тамаринд'] },
	{ tag: 'red_meat', words: ['говя', 'стейк', 'баранин', 'ягнят', 'свинин', 'телятин', 'антрекот', 'בקר', 'סטייק', 'אנטריקוט', 'כבש', 'טלה=', 'חזיר', 'beef', 'steak', 'lamb', 'pork', 'veal', 'mutton'], not: ['бульон', 'broth', 'курин', 'куриц', 'индейк', 'chicken', 'turkey', 'עופ', 'עוף', 'הודו'] },
	{ tag: 'egg', words: ['яйц', 'яичн', 'омлет', 'глазунь', 'шакшук', 'ביצ', 'חביתה', 'שקשוקה', 'egg=', 'eggs=', 'omelet'], not: ['белок яич', 'яичный белок', 'белки яич', 'חלבונ', 'egg white', 'eggplant', 'баклажан', 'лапша', 'noodle', 'bread', 'хлеб', 'халл', 'חלה'] },
	{ tag: 'nuts', words: ['орех', 'миндал', 'кешью', 'фисташ', 'фундук', 'арахис', 'пекан', 'макадами', 'אגוז', 'שקד', 'קשיו', 'פיסטוק', 'בוטנ', 'לוז=', 'אגוזי לוז', 'פקאנ', 'nuts=', 'nut=', 'almond', 'cashew', 'pistachio', 'hazelnut', 'peanut', 'pecan', 'walnut', 'macadamia'], not: ['кокос', 'מוסקט', 'nutmeg', 'coconut', 'almond milk', 'миндальное молоко', 'חלב שקדים'] },
	{ tag: 'coffee', words: ['кофе', 'эспрессо', 'капучино', 'латте', 'американо', 'קפה', 'אספרסו', 'הפוכ', 'קפוצינו', 'coffee', 'espresso', 'cappuccino', 'latte'], not: ['без кофеина', 'נטול קפאינ', 'decaf', 'сливки', 'שמנת', 'cream'] },
	{ tag: 'tahini', words: ['тхин', 'тахин', 'хумус', 'טחינ', 'סלט חומוס', 'ממרח חומוס', 'חומוס מוכנ', 'tahini', 'hummus'], not: ['зерно', 'нут=', 'גרגרי', 'chickpea'] },
	{ tag: 'alcohol', words: ['пиво', 'вино=', 'вина=', 'водк', 'виски', 'коньяк', 'ликер', 'ром=', 'текил', 'джин=', 'арак=', 'בירה', 'יינ=', 'וודקה', 'ויסקי', 'ערק', 'beer=', 'wine', 'vodka', 'whiskey', 'whisky', 'liqueur', 'rum=', 'gin=', 'tequila'], not: ['безалкогольн', 'уксус', 'חומצ', 'נטול אלכוהול', 'non alcoholic', 'vinegar', 'cooking wine', 'root beer'] },
	{ tag: 'legume', words: ['нут=', 'нута=', 'нутом=', 'фасол', 'чечевиц', 'горох', 'бобы', 'эдамам', 'маш=', 'тофу', 'хумус', 'עדש', 'שעועית', 'אפונה', 'פול=', 'טופו', 'אדממה', 'חומוס', 'beans', 'lentil', 'chickpea', 'peas=', 'tofu', 'edamame', 'hummus'], not: ['кофейн', 'coffee', 'cocoa', 'vanilla', 'jelly beans', 'green beans', 'стручков', 'тхин', 'tahini', 'арахис', 'peanut'], groups: ['Бобовые'] },
	{ tag: 'oily_fish', words: ['лосос', 'семг', 'скумбри', 'сардин', 'форел', 'сельдь', 'сельди=', 'סלמונ', 'מקרל', 'סרדינ', 'פורל', 'הרינג', 'salmon', 'mackerel', 'sardine', 'trout', 'herring'] },
	{ tag: 'whole_grain', words: ['цельнозерн', 'ржан', 'бурый рис', 'гречк', 'овсян', 'хлопья овсян', 'булгур', 'киноа', 'מלא=', 'מלאה', 'כוסמת', 'שיבולת', 'בורגול', 'קינואה', 'whole wheat', 'whole grain', 'oats', 'oatmeal', 'buckwheat', 'bulgur', 'quinoa', 'brown rice'], not: ['печенье', 'עוגיות', 'cookie'] }
];

const compile = (p: string) =>
	p.split('+').map((part) => {
		const whole = part.endsWith('=');
		return { text: ` ${norm(whole ? part.slice(0, -1) : part)}${whole ? ' ' : ''}` };
	});
const COMPILED = RULES.map((r) => ({ ...r, words: r.words.map(compile), not: (r.not ?? []).map(compile) }));
const has = (hay: string, parts: { text: string }[]) => parts.every((x) => hay.includes(x.text));

/** the tags of a food by its names (any language, joined) and its everyday group */
export function tagsByName(names: string, group: string | null = null): FoodTag[] {
	const hay = ` ${norm(names)} `;
	return COMPILED.filter((r) => ((group && r.groups?.includes(group)) || r.words.some((w) => has(hay, w))) && !r.not.some((w) => has(hay, w))).map((r) => r.tag);
}

/** a tag set with the owner's hand: tags added, tags taken off */
export function withHand(auto: FoodTag[], hand: { tag: string; on: boolean }[]): FoodTag[] {
	const out = new Set<FoodTag>(auto);
	for (const h of hand) {
		if (!isFoodTag(h.tag)) continue;
		if (h.on) out.add(h.tag);
		else out.delete(h.tag);
	}
	return [...out];
}

export const FOOD_TAGS = RULES.map((r) => r.tag);
export const isFoodTag = (t: unknown): t is FoodTag => typeof t === 'string' && (FOOD_TAGS as string[]).includes(t);

/**
 * The red lines a food shows: groups A and B only with a flag of the profile they need; group D only when nothing
 * stronger is there (white bread is «белая мука», not «хлеб по лимиту»). In the order of the catalog: A first.
 */
export function linesOf(tags: FoodTag[], health: Pick<HealthProfile, 'medFlags' | 'conditionFlags'>): FoodTag[] {
	const flags = new Set<string>([...health.medFlags, ...health.conditionFlags]);
	const shown = tags.filter((t) => {
		const l = LINE[t];
		return !!l && (!l.needs || l.needs.some((f) => flags.has(f)));
	});
	const strong = shown.some((t) => LINE[t]!.group !== 'D');
	// beer is a drink of group B and alcohol of group D: one reminder is enough
	return shown.filter((t) => !(strong && LINE[t]!.group === 'D')).sort((a, b) => ORDER[a] - ORDER[b]);
}

/** a food is of group C: the shopping list does not suggest it */
export const isAvoided = (lines: FoodTag[]) => lines.some((t) => LINE[t]?.group === 'C');
