import type { Meal } from '../../food.js';
import type { DayType, Place } from '../../plan.js';

/**
 * Spec 014, «Блюда: библиотека с альтернативами» — the program's dishes as foods of the catalog with grams. A food is
 * named by its everyday Russian name or by its catalog ref (the Ministry's «צמרת» for what the everyday list lacks:
 * white cheese 5%, tvorog 5% without added salt, sea bream, ground turkey). General texts: nothing personal.
 */
export interface DishSeed {
	code: string;
	slot: Meal;
	name: string;
	place: Place;
	note?: string;
	/** what the week's rules count: legumes, fish, red meat */
	tags?: DishTag[];
	/** only on these day types (the shakshuka — the weekend's) */
	days?: DayType[];
	/** only for the night shift: never put by the generator or offered by «Заменить» */
	night?: true;
	items: [food: string, grams: number][];
}
export type DishTag = 'legume' | 'fish' | 'red_meat';

const GVINA = 'moh:532'; // גבינה לבנה 5%
const TVOROG = 'moh:520'; // טבורוג 5% ללא תוספת מלח
const DENIS = 'moh:9691'; // דג דניס, מבושל
const TURKEY_MINCE = 'moh:1026'; // בשר הודו טחון, מבושל
/** the dish's words for the foods taken by the catalog's code (its own names are Hebrew or English) */
export const ITEM_NAME: Record<string, string> = { [GVINA]: 'Гвина 5%', [TVOROG]: 'Тбурог 5%', [DENIS]: 'Денис (дорада)', [TURKEY_MINCE]: 'Фарш индейки' };

export const DISHES: DishSeed[] = [
	// ── завтрак ≈400–470 ккал, белок от 25 г ──
	{ code: 'З1', slot: 'breakfast', name: 'Гвина 5%, цельнозерновой хлеб, овощи', place: 'home', items: [[GVINA, 200], ['Хлеб цельнозерновой', 64], ['Огурец', 100], ['Помидор', 60], ['Перец сладкий', 40]] },
	{ code: 'З2', slot: 'breakfast', name: 'Овсянка на молоке, греческий йогурт, ягоды, орехи', place: 'home', items: [['Хлопья овсяные (сухие)', 50], ['Молоко 1%', 200], ['Греческий йогурт 0%', 150], ['Черника', 100], ['Грецкий орех', 10]] },
	{ code: 'З3', slot: 'breakfast', name: 'Омлет из 2 яиц и 2 белков с овощами, хлеб, гвина 5%', place: 'home', items: [['Яйцо куриное', 100], ['Яичный белок', 66], ['Шпинат', 60], ['Перец сладкий', 50], ['Лук репчатый', 40], ['Масло оливковое', 4.5], ['Хлеб цельнозерновой', 32], [GVINA, 100]] },
	{ code: 'З4', slot: 'breakfast', name: 'Тбурог 5%, яблоко, молотый лён, орехи', place: 'home', items: [[TVOROG, 250], ['Яблоко', 150], ['Льняное семя', 10], ['Грецкий орех', 10]] },
	{ code: 'З5', slot: 'breakfast', name: 'Шакшука, хлеб, гвина 5%', place: 'home', note: 'выходные', days: ['weekend'], items: [['Яйцо куриное', 100], ['Помидор', 150], ['Перец сладкий', 100], ['Лук репчатый', 50], ['Масло оливковое', 4.5], ['Хлеб цельнозерновой', 32], [GVINA, 100]] },
	{ code: 'З6', slot: 'breakfast', name: 'С собой: греческий йогурт, овсяные хлопья, банан, орехи', place: 'office', items: [['Греческий йогурт 0%', 200], ['Хлопья овсяные (сухие)', 40], ['Банан', 118], ['Грецкий орех', 10]] },
	// ── обед в офисе ≈450–620 ккал: половина тарелки овощи, четверть белок, четверть крупа или бобовые ──
	{ code: 'О1', slot: 'lunch', name: 'Курица на гриле, большой салат, бургуль', place: 'office', note: 'столовая; соус отдельно, хлеба нет', items: [['Куриная грудка (готовая)', 150], ['Салат израильский', 250], ['Масло оливковое', 4.5], ['Булгур варёный', 150]] },
	{ code: 'О2', slot: 'lunch', name: 'Рыба на гриле, овощи, бурый рис', place: 'office', note: 'столовая', tags: ['fish'], items: [['Лосось (готовый)', 150], ['Овощи тушёные', 200], ['Рис бурый варёный', 150]] },
	{ code: 'О3', slot: 'lunch', name: 'Бобовая тарелка: нут, индейка, салат, бургуль', place: 'office', note: 'столовая', tags: ['legume'], items: [['Нут варёный', 200], ['Индейка грудка', 100], ['Салат израильский', 150], ['Булгур варёный', 100]] },
	{ code: 'О4', slot: 'lunch', name: 'Курица с овощами и рисом', place: 'office', note: 'столовая; азиатский соус отдельно', items: [['Куриная грудка (готовая)', 150], ['Овощи тушёные', 200], ['Рис бурый варёный', 150]] },
	{ code: 'О5', slot: 'lunch', name: 'Контейнер из дома: киноа, нут, тунец, овощи', place: 'office', note: 'собрать накануне вечером', tags: ['legume', 'fish'], items: [['Киноа варёная', 150], ['Нут варёный', 100], ['Тунец консервированный в воде', 120], ['Салат израильский', 200], ['Масло оливковое', 13.5]] },
	// ── обед дома ≈480–580 ккал ──
	{ code: 'Д1', slot: 'lunch', name: 'Лосось в духовке, батат, салат', place: 'home', tags: ['fish'], items: [['Лосось (готовый)', 150], ['Батат печёный', 200], ['Салат израильский', 150], ['Масло оливковое', 4.5]] },
	{ code: 'Д2', slot: 'lunch', name: 'Чечевичный суп без кубика, курица, салат', place: 'home', tags: ['legume'], items: [['Чечевица варёная', 180], ['Морковь', 60], ['Лук репчатый', 50], ['Помидор', 110], ['Куриная грудка (готовая)', 100], ['Салат израильский', 150]] },
	{ code: 'Д3', slot: 'lunch', name: 'Куриное бедро без кожи, фасоль, овощи', place: 'home', tags: ['legume'], items: [['Куриное бедро (готовое)', 150], ['Фасоль красная варёная', 150], ['Овощи тушёные', 200]] },
	{ code: 'Д4', slot: 'lunch', name: 'Фарш индейки с кабачками и томатами, бургуль', place: 'home', items: [[TURKEY_MINCE, 150], ['Кабачок', 200], ['Помидор', 100], ['Булгур варёный', 150], ['Масло оливковое', 4.5]] },
	// ── ужин ≈300–430 ккал, почти без крахмала ──
	{ code: 'У1', slot: 'dinner', name: 'Большой салат с курицей', place: 'any', items: [['Салат израильский', 300], ['Куриная грудка (готовая)', 150], ['Масло оливковое', 13.5]] },
	{ code: 'У2', slot: 'dinner', name: 'Рыба на сковороде, овощи гриль', place: 'home', tags: ['fish'], items: [[DENIS, 150], ['Овощи тушёные', 250]] },
	{ code: 'У3', slot: 'dinner', name: 'Омлет с овощами, салат, гвина 5%', place: 'any', items: [['Яйцо куриное', 100], ['Яичный белок', 66], ['Овощи тушёные', 150], ['Салат израильский', 150], [GVINA, 100]] },
	{ code: 'У4', slot: 'dinner', name: 'Тушёная фасоль с томатами, греческий йогурт', place: 'any', tags: ['legume'], items: [['Фасоль белая варёная', 180], ['Помидор', 80], ['Овощи тушёные', 100], ['Греческий йогурт 0%', 150]] },
	{ code: 'У5', slot: 'dinner', name: 'Домашний овощной суп, тбурог 5%', place: 'any', items: [['Овощи тушёные', 300], [TVOROG, 200]] },
	{ code: 'У6', slot: 'dinner', name: 'Тофу с овощами', place: 'any', note: 'соевый соус — только с пониженной солью, чайная ложка', tags: ['legume'], items: [['Тофу', 150], ['Овощи тушёные', 250], ['Масло оливковое', 13.5]] },
	{ code: 'У7', slot: 'dinner', name: 'Запечённая индейка, салат, тушёные овощи', place: 'home', items: [['Индейка грудка', 150], ['Салат израильский', 150], ['Овощи тушёные', 150]] },
	// ── перекус ≈120–180 ккал ──
	{ code: 'П1', slot: 'snack', name: 'Яблоко и несолёные орехи', place: 'any', items: [['Яблоко', 150], ['Миндаль', 15]] },
	{ code: 'П2', slot: 'snack', name: 'Греческий йогурт с корицей', place: 'any', items: [['Греческий йогурт 0%', 200]] },
	{ code: 'П3', slot: 'snack', name: 'Овощные палочки и хумус', place: 'any', items: [['Морковь', 100], ['Огурец', 100], ['Хумус', 30]] },
	{ code: 'П4', slot: 'snack', name: 'Апельсин и орехи', place: 'any', items: [['Апельсин', 131], ['Грецкий орех', 10]] },
	{ code: 'П5', slot: 'snack', name: 'Банан и молоко 1%', place: 'any', items: [['Банан', 118], ['Молоко 1%', 150]] },
	{ code: 'П6', slot: 'snack', name: 'Эдамаме без соли', place: 'any', tags: ['legume'], items: [['Эдамаме', 100]] },
	// ── ночная смена: два перекуса с собой ──
	{ code: 'Н1', slot: 'snack', name: 'На смену: йогурт, фрукт, несолёные орехи', place: 'any', night: true, note: 'кофе — только в первой половине смены', items: [['Греческий йогурт 0%', 200], ['Яблоко', 150], ['Миндаль', 15]] }
];

/** the type of a day by the weekday (0 — Sunday): the office Sun, Tue–Thu, work from home Mon, the weekend Fri–Sat */
export const DAY_TYPES: DayType[] = ['office', 'home', 'office', 'office', 'office', 'weekend', 'weekend'];

/**
 * The spec's first week, by the weekday (0 — Sunday): breakfast, lunch, snack, dinner. null — the free meal of the
 * week (Saturday's lunch). The generator of step 4 takes over from here.
 */
export const WEEK_TEMPLATE: Record<number, Record<Meal, string | null>> = {
	0: { breakfast: 'З2', lunch: 'О1', snack: 'П1', dinner: 'У4' },
	1: { breakfast: 'З1', lunch: 'Д2', snack: 'П2', dinner: 'У2' },
	2: { breakfast: 'З4', lunch: 'О2', snack: 'П4', dinner: 'У3' },
	3: { breakfast: 'З3', lunch: 'О3', snack: 'П5', dinner: 'У7' },
	4: { breakfast: 'З2', lunch: 'О5', snack: 'П1', dinner: 'У6' },
	5: { breakfast: 'З5', lunch: 'Д1', snack: 'П3', dinner: 'У1' },
	6: { breakfast: 'З1', lunch: null, snack: 'П4', dinner: 'У5' }
};
