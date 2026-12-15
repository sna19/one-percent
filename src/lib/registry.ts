/**
 * #29 — the registry of the app's own rules: every number the owner may tune (a limit, a term, a threshold)
 * lives here, with its default, its range and a «?» text. The «Приложение» screen is built from this list;
 * a new number-rule goes here and nowhere else (Definition of Done).
 *
 * Values are kept in `app_settings` (key → value); a key without a row has its default.
 */

export type Group = 'general' | 'inbox' | 'today' | 'week' | 'goals' | 'food';

export const GROUPS: { key: Group; title: string }[] = [
	{ key: 'general', title: 'Общее' },
	{ key: 'inbox', title: 'Входящие' },
	{ key: 'today', title: 'Сегодня' },
	{ key: 'week', title: 'Неделя и итоги' },
	{ key: 'goals', title: 'Цели' },
	{ key: 'food', title: 'Питание и программа' }
];

interface Base {
	key: string;
	group: Group;
	title: string;
	/** what it changes, why the default, where the effect shows */
	help: string;
}
export interface IntSetting extends Base {
	type: 'int';
	default: number;
	min: number;
	max: number;
	unit?: string;
	/** − / + move by this much (default 1) */
	step?: number;
	/** null is allowed («без лимита») */
	nullable?: boolean;
}
export interface ChoiceSetting extends Base {
	type: 'choice';
	default: string;
	options: { value: string; label: string }[];
}
/** Shown, not changed in the app: the reason is in its help. */
export interface InfoSetting extends Base {
	type: 'info';
	default: string;
	text: string;
}
export type Setting = IntSetting | ChoiceSetting | InfoSetting;

export const SETTINGS: Setting[] = [
	{
		key: 'week.start',
		group: 'general',
		type: 'info',
		title: 'Неделя начинается',
		default: 'sunday',
		text: 'с воскресенья',
		help:
			'Неделя в приложении — с воскресенья по субботу, как рабочая неделя в Израиле: план, итоги и «Сегодня» листаются по таким неделям. Переключить на понедельник пока нельзя: все планы недель и их итоги хранятся по воскресеньям, и смена начала потребовала бы пересчитать старые недели. Если понадобится — это отдельная задача.'
	},
	{
		key: 'today.flash',
		group: 'today',
		type: 'choice',
		title: 'Вспышка после отметки',
		default: '2500',
		options: [
			{ value: '0', label: 'выкл' },
			{ value: '1500', label: '1,5 с' },
			{ value: '2500', label: '2,5 с' },
			{ value: '4000', label: '4 с' }
		],
		help:
			'Сколько держится строка внизу после отметки практики («+20 мин · Итальянский» с майлстоном). 2,5 секунды хватает прочитать и не мешает следующей отметке. «Выкл» — отметка без вспышки; отменить её можно, сняв галочку.'
	},
	{
		key: 'today.next_meal',
		group: 'today',
		type: 'choice',
		title: 'Карточка «Следующий приём»',
		default: 'home',
		options: [
			{ value: 'off', label: 'выкл' },
			{ value: 'home', label: 'дома' },
			{ value: 'all', label: 'всегда' }
		],
		help: 'Карточка программы питания на «Сегодня»: «Следующий приём: 12:30 — блюдо» с «Съел по плану» и «Заменить». По умолчанию — в дни работы из дома: там еда по часам — главная защита от перекусов. «Всегда» — каждый день.'
	},
	{
		key: 'today.layout',
		group: 'today',
		type: 'choice',
		title: 'Вид навыков',
		default: 'rotate',
		options: [
			{ value: 'rotate', label: 'Каждый день другой' },
			{ value: 'garden', label: 'Сад' },
			{ value: 'rings', label: 'Кольца' },
			{ value: 'sky', label: 'Созвездие' },
			{ value: 'strip', label: 'Ритм недели' },
			{ value: 'zones', label: 'Карточки' },
			{ value: 'classic', label: 'Прежний' }
		],
		help:
			'Как нарисованы навыки дня (владелец 8.12.2026: «визуализации на выбор — чтобы не привыкать, но было эстетично»). Сад — практика растёт из семечка в цветок; кольца — кольцо замыкается к норме; созвездие — отмеченные навыки зажигаются звёздами; ритм недели — семь точек недели у каждого навыка; карточки и прежний — списком. «Каждый день другой» меняет вид каждый день. Тап по рисунку — отметка, по названию — карточка навыка. Выбирается и в «⋯» на «Навыках».'
	},
	{
		key: 'today.deeds_rows',
		group: 'today',
		type: 'int',
		title: 'Строк в зоне дел',
		default: 5,
		min: 3,
		max: 12,
		help: 'Сколько дел видно в зоне «Дела» на «Сегодня», остальные — за «ещё N». Пять — чтобы дела не заслоняли навыки; лишние ждут в своей сфере.'
	},
	{
		key: 'today.steps_rows',
		group: 'today',
		type: 'int',
		title: 'Строк «Шагов» наверху',
		default: 3,
		min: 1,
		max: 6,
		help:
			'Сколько шагов без практики видно в блоке «Шаги» наверху «Сегодня», остальные — за «ещё N». Три — чтобы шаги напоминали о себе, но не вытесняли практики дня.'
	},
	{
		key: 'stale_days',
		group: 'inbox',
		type: 'int',
		title: 'Старые записи и шаги',
		default: 14,
		min: 7,
		max: 60,
		unit: 'дн',
		help:
			'Через сколько дней запись «Входящих» или шаг цели получают метку возраста («2 нед»). Две недели — срок, после которого несделанное уже стоит разобрать: сделать, перенести или убрать. Метка без красного и без счётчиков.'
	},
	{
		key: 'inbox.history_days',
		group: 'inbox',
		type: 'int',
		title: 'История разобранного',
		default: 30,
		min: 7,
		max: 365,
		unit: 'дн',
		help: 'Сколько дней разобранные и закрытые записи видны в «Истории» «Входящих». Месяц — чтобы найти недавно разобранное; сами записи не удаляются.'
	},
	{
		key: 'plan.day_overload',
		group: 'week',
		type: 'int',
		title: 'Перегруз дня',
		default: 6,
		min: 3,
		max: 15,
		unit: 'практик',
		help:
			'Сколько практик в плане одного дня — ещё нормально. Выше — план недели мягко предупреждает у этого дня: перегруженный день обычно кончается «по плану 3 из 10», и тогда выпадают как раз фундаментальные цели.'
	},
	{
		key: 'plan_limit',
		group: 'week',
		type: 'int',
		title: 'Практик в плане недели',
		default: 0,
		min: 1,
		max: 200,
		nullable: true,
		help:
			'Мягкий лимит числа практик в плане недели: выше него план недели и итоги предупреждают о перегрузе. По умолчанию без лимита — его стоит поставить, когда станет видно, сколько практик реально тянется за неделю.'
	},
	{
		key: 'review.max_rows',
		group: 'week',
		type: 'int',
		title: 'Строк в блоке итогов',
		default: 3,
		min: 1,
		max: 10,
		help: 'Сколько строк показывает каждый блок итогов недели (затухающие цели, майлстоны), остальные — за «ещё N». Три — чтобы итоги читались за минуту.'
	},
	{
		key: 'review.stuck_step_days',
		group: 'week',
		type: 'int',
		title: 'Застрявший шаг в итогах',
		default: 21,
		min: 7,
		max: 60,
		unit: 'дн',
		help:
			'Через сколько дней несделанный шаг попадает в итоги недели вопросом «что мешает?». Три недели — дольше, чем метка возраста на экране цели: в итоги стоит выносить то, что застряло всерьёз.'
	},
	{
		key: 'goals.focus_max',
		group: 'goals',
		type: 'int',
		title: 'Цели в фокусе',
		default: 3,
		min: 1,
		max: 5,
		help:
			'Сколько целей можно отметить ★ на неделю. Лимит — защита от главной проблемы: новые цели вытесняют фундаментальные. Больше фокусов — меньше фокуса. Если уменьшить ниже числа ★ этой недели, приложение спросит, какие снять.'
	},
	// Spec 014 «Программа питания», step 1. Calories, protein and the sodium target stay in «Вес и цели» (one source).
	{
		key: 'food.fiber',
		group: 'food',
		type: 'int',
		title: 'Клетчатка в день',
		default: 35,
		min: 20,
		max: 50,
		unit: 'г',
		help:
			'Цель по клетчатке в «Питании» и «Программе». Клетчатка снижает холестерин ЛПНП и сахар и даёт сытость; меньше 30 г — уже мало. Её дают бобовые, овощи, цельные крупы, ягоды и орехи.'
	},
	{
		key: 'food.potassium',
		group: 'food',
		type: 'int',
		title: 'Калий из еды',
		default: 3500,
		min: 2500,
		max: 4700,
		step: 100,
		unit: 'мг',
		help:
			'Цель по калию за день (ВОЗ — не меньше 3500 мг). Калий помогает давлению. Только из еды — овощи, фрукты, бобовые, йогурт; добавки и соль с калием — только с врачом, особенно с лекарствами, которые задерживают калий.'
	},
	{
		key: 'food.sodium_limit',
		group: 'food',
		type: 'int',
		title: 'Натрий: предел дня',
		default: 2300,
		min: 1500,
		max: 3000,
		step: 100,
		unit: 'мг',
		help:
			'Цель по натрию задаётся в «Вес и цели», а это верхний предел: день выше него считается солёным. 2300 мг натрия — около 6 г соли. Меньше соли — ниже давление, эффект виден за 2–4 недели.'
	},
	{
		key: 'food.sat_fat',
		group: 'food',
		type: 'int',
		title: 'Насыщенные жиры',
		default: 15,
		min: 10,
		max: 22,
		unit: 'г',
		help:
			'Предел за день. Насыщенные жиры поднимают ЛПНП; цель — меньше 7% калорий (при 2000 ккал около 15 г). Их много в жирных сырах, сливочном масле, колбасах, выпечке.'
	},
	{
		key: 'food.sugar',
		group: 'food',
		type: 'int',
		title: 'Сахара в день',
		default: 50,
		min: 20,
		max: 80,
		unit: 'г',
		help:
			'Предел по всем сахарам. База продуктов не отделяет добавленный сахар от сахара фруктов и молока, поэтому считается всё: 50 г — это примерно 25 г добавленного (цель для триглицеридов и печени) плюс два фрукта и молочное.'
	},
	{
		key: 'food.swap_kcal',
		group: 'food',
		type: 'int',
		title: 'Замена блюда: разница калорий',
		default: 15,
		min: 5,
		max: 30,
		unit: '%',
		help: '«Заменить» в плане дня предлагает блюда того же приёма, которые отличаются по калориям не больше чем на столько процентов: план дня не уплывает. Если таких меньше двух, показываются два самых близких.'
	},
	{
		key: 'food.free_meal',
		group: 'food',
		type: 'int',
		title: 'Свободный приём',
		default: 700,
		min: 400,
		max: 900,
		step: 50,
		unit: 'ккал',
		help: 'Раз в неделю — приём без меню, запланированный заранее вместо срыва: один приём, а не весь день. В плане дня он считается этим числом калорий.'
	},
	{
		key: 'food.day_kcal_min',
		group: 'food',
		type: 'int',
		title: 'План дня: калорий не меньше',
		default: 1700,
		min: 1400,
		max: 2400,
		step: 50,
		unit: 'ккал',
		help: 'Генератор недели держит каждый день плана в этих пределах — вместе с запасом (следующая строка). Ниже — день недоест и сорвётся вечером; выше — нет дефицита для веса. Нарушение показывается словами в «Неделе».'
	},
	{
		key: 'food.day_kcal_max',
		group: 'food',
		type: 'int',
		title: 'План дня: калорий не больше',
		default: 1900,
		min: 1500,
		max: 2600,
		step: 50,
		unit: 'ккал',
		help: 'Верхний предел дня плана вместе с запасом. Остаток до нормы «Вес и цели» — свободный.'
	},
	{
		key: 'food.plan_reserve',
		group: 'food',
		type: 'int',
		title: 'Запас сверх блюд',
		default: 250,
		min: 0,
		max: 500,
		step: 50,
		unit: 'ккал',
		help: 'Кофе с молоком, второй фрукт, лишняя тарелка овощей — то, чего нет в блюдах, но что съедается каждый день. Блюда библиотеки дают 1 300–1 670 ккал в день; с запасом день плана попадает в пределы выше.'
	},
	{
		key: 'food.week_legumes',
		group: 'food',
		type: 'int',
		title: 'Бобовые в неделю: не меньше',
		default: 4,
		min: 0,
		max: 10,
		unit: 'приёмов',
		help: 'Фасоль, нут, чечевица, тофу, эдамаме: клетчатка, калий и белок без насыщенного жира — для давления и ЛПНП. Генератор недели ставит столько приёмов с бобовыми.'
	},
	{
		key: 'food.week_fish',
		group: 'food',
		type: 'int',
		title: 'Рыба в неделю: не меньше',
		default: 2,
		min: 0,
		max: 7,
		unit: 'приёмов',
		help: 'Рыба дважды в неделю — омега-3 для сердца и сосудов и белок без насыщенного жира.'
	},
	{
		key: 'food.week_repeat',
		group: 'food',
		type: 'int',
		title: 'Одно блюдо в неделю: не больше',
		default: 2,
		min: 1,
		max: 7,
		unit: 'раз',
		help: 'Разнообразие: одно и то же блюдо больше двух раз за неделю приедается, и план бросают. Перекусов в библиотеке шесть на семь дней — один повторится.'
	},
	{
		key: 'food.time_breakfast',
		group: 'food',
		type: 'choice',
		title: 'Завтрак',
		default: '08:00',
		options: [{ value: '06:00', label: '6:00' }, { value: '06:30', label: '6:30' }, { value: '07:00', label: '7:00' }, { value: '07:30', label: '7:30' }, { value: '08:00', label: '8:00' }, { value: '08:30', label: '8:30' }, { value: '09:00', label: '9:00' }, { value: '09:30', label: '9:30' }, { value: '10:00', label: '10:00' }],
		help: 'Время приёмов по плану: с ним карточка «Следующий приём» на «Сегодня» знает, какой приём следующий. В день работы из дома еда по часам — главная защита от перекусов у рабочего места.'
	},
	{
		key: 'food.time_lunch',
		group: 'food',
		type: 'choice',
		title: 'Обед',
		default: '12:30',
		options: [{ value: '11:00', label: '11:00' }, { value: '11:30', label: '11:30' }, { value: '12:00', label: '12:00' }, { value: '12:30', label: '12:30' }, { value: '13:00', label: '13:00' }, { value: '13:30', label: '13:30' }, { value: '14:00', label: '14:00' }, { value: '14:30', label: '14:30' }],
		help: 'Время обеда в плане. В офисе обед обычно раньше — около 12:00; карточка показывает время как ориентир.'
	},
	{
		key: 'food.time_snack',
		group: 'food',
		type: 'choice',
		title: 'Перекус',
		default: '15:30',
		options: [{ value: '14:00', label: '14:00' }, { value: '14:30', label: '14:30' }, { value: '15:00', label: '15:00' }, { value: '15:30', label: '15:30' }, { value: '16:00', label: '16:00' }, { value: '16:30', label: '16:30' }, { value: '17:00', label: '17:00' }, { value: '17:30', label: '17:30' }],
		help: 'Перекус разложен заранее и съедается в своё время, а не «по ходу» работы.'
	},
	{
		key: 'food.time_dinner',
		group: 'food',
		type: 'choice',
		title: 'Ужин',
		default: '19:00',
		options: [{ value: '17:00', label: '17:00' }, { value: '17:30', label: '17:30' }, { value: '18:00', label: '18:00' }, { value: '18:30', label: '18:30' }, { value: '19:00', label: '19:00' }, { value: '19:30', label: '19:30' }, { value: '20:00', label: '20:00' }, { value: '20:30', label: '20:30' }],
		help: 'Ужин — до закрытия кухни. В ночную смену плотный ужин в это время — главный приём перед сменой.'
	},
	{
		key: 'food.kitchen_close',
		group: 'food',
		type: 'choice',
		title: 'Кухня закрыта с',
		default: '20:00',
		options: [{ value: '18:30', label: '18:30' }, { value: '19:00', label: '19:00' }, { value: '19:30', label: '19:30' }, { value: '20:00', label: '20:00' }, { value: '20:30', label: '20:30' }, { value: '21:00', label: '21:00' }, { value: '21:30', label: '21:30' }],
		help: 'Вечерняя еда — главный триггер. После этого времени — вода, газированная вода с лимоном, чай без солодки. Запись в «Питании», сделанная позже, получает тихую пометку «после кухни» — без упрёка. В ночную смену правило не действует.'
	},
	{
		key: 'food.shop_day',
		group: 'food',
		type: 'choice',
		title: 'Большая закупка',
		default: '5',
		options: [
			{ value: '0', label: 'Вс' },
			{ value: '1', label: 'Пн' },
			{ value: '2', label: 'Вт' },
			{ value: '3', label: 'Ср' },
			{ value: '4', label: 'Чт' },
			{ value: '5', label: 'Пт' },
			{ value: '6', label: 'Сб' }
		],
		help: '«Купить» считает продукты плана до дня перед следующей большой закупкой: в этот день — на неделю вперёд, в другие — что ещё нужно до неё.'
	},
	{
		key: 'food.fresh_day',
		group: 'food',
		type: 'choice',
		title: 'Свежая докупка',
		default: '1',
		options: [
			{ value: '0', label: 'Вс' },
			{ value: '1', label: 'Пн' },
			{ value: '2', label: 'Вт' },
			{ value: '3', label: 'Ср' },
			{ value: '4', label: 'Чт' },
			{ value: '5', label: 'Пт' },
			{ value: '6', label: 'Сб' }
		],
		help: 'Овощи, фрукты и рыба — на несколько дней: на большой закупке их берут только до этого дня, остальное — в него, свежим.'
	},
	{
		key: 'food.cut_weeks',
		group: 'food',
		type: 'int',
		title: 'Вес стоит: недель',
		default: 2,
		min: 1,
		max: 6,
		unit: 'нед',
		help: 'Если столько недель подряд план соблюдается (порог ниже), а тренд веса не падает, «Итоги недели» предлагают снизить норму калорий. Решаете вы.'
	},
	{
		key: 'food.cut_adherence',
		group: 'food',
		type: 'int',
		title: 'План соблюдён: от',
		default: 80,
		min: 50,
		max: 100,
		step: 5,
		unit: '%',
		help: 'Доля приёмов с блюдом, съеденных по плану (или заменой из «Заменить»). Только при таком соблюдении стоящий вес — повод снизить норму: иначе дело не в норме.'
	},
	{
		key: 'food.cut_kcal',
		group: 'food',
		type: 'int',
		title: 'Снизить норму на',
		default: 100,
		min: 50,
		max: 300,
		step: 50,
		unit: 'ккал',
		help: 'Насколько «Итоги недели» предлагают снизить норму «Вес и цели», когда вес стоит при соблюдённом плане. Ниже 1 500 ккал (1 200 — для женщин) не предлагается: это вопрос к врачу.'
	},
	{
		key: 'food.salt_bp_min',
		group: 'food',
		type: 'int',
		title: 'Соль и давление: замеров от',
		default: 2,
		min: 1,
		max: 7,
		unit: 'замеров',
		help: '«Итоги недели» показывают среднее давление после солёных дней и после остальных, только если с каждой стороны есть столько замеров. Меньше — случайность, а не картина.'
	},
	{
		key: 'food.bread',
		group: 'food',
		type: 'int',
		title: 'Хлеб в день',
		default: 2,
		min: 0,
		max: 4,
		unit: 'ломт.',
		help: 'Красная линия D: хлеб — по лимиту, цельнозерновой. Хлеб — триггер и главный источник соли в еде. Белый хлеб и выпечка — отдельная линия C.'
	},
	{
		key: 'food.dried_fruit',
		group: 'food',
		type: 'int',
		title: 'Финики и сухофрукты в день',
		default: 30,
		min: 0,
		max: 60,
		step: 5,
		unit: 'г',
		help: 'Красная линия D: финики и сухофрукты полезны, но сахар в них плотный. 30 г — это два финика.'
	},
	{
		key: 'food.red_meat',
		group: 'food',
		type: 'int',
		title: 'Красное мясо в неделю',
		default: 1,
		min: 0,
		max: 3,
		unit: 'раз',
		help: 'Красная линия D: говядина, баранина, свинина — насыщенные жиры и мочевая кислота. Колбасы — отдельная линия C.'
	},
	{
		key: 'food.eggs',
		group: 'food',
		type: 'int',
		title: 'Яйца в день',
		default: 2,
		min: 0,
		max: 3,
		unit: 'шт',
		help: 'Красная линия D: 1–2 яйца в день — хороший белок; больше — уже по лимиту.'
	},
	{
		key: 'food.nuts',
		group: 'food',
		type: 'int',
		title: 'Несолёные орехи в день',
		default: 30,
		min: 10,
		max: 60,
		step: 5,
		unit: 'г',
		help: 'Красная линия D: орехи — полезные жиры, но 100 г — это 600 ккал. 30 г — горсть. Солёные орехи — линия C.'
	},
	{
		key: 'food.coffee',
		group: 'food',
		type: 'int',
		title: 'Кофе в день',
		default: 3,
		min: 0,
		max: 5,
		unit: 'чаш.',
		help: 'Красная линия D: до трёх чашек, последняя до 16:00 — давление и сон.'
	},
	{
		key: 'food.tahini',
		group: 'food',
		type: 'int',
		title: 'Тхина и хумус в день',
		default: 2,
		min: 0,
		max: 4,
		unit: 'ст. л.',
		help: 'Красная линия D: сырая тхина — 1–2 столовые ложки; в покупном хумусе много соли — 2 ложки.'
	},
	{
		key: 'food.alcohol',
		group: 'food',
		type: 'int',
		title: 'Алкоголь за выход',
		default: 1,
		min: 0,
		max: 2,
		unit: 'порц.',
		help: 'Красная линия D: в будни — 0, за выход — не больше этого. Алкоголь поднимает триглицериды, мочевую кислоту и давление; пиво — отдельная линия B.'
	}
];

export const SETTING = Object.fromEntries(SETTINGS.map((s) => [s.key, s])) as Record<string, Setting>;

/** Every value with its default filled in; a stored value that no longer fits its range falls back to the default. */
export type Values = Record<string, number | string | null>;

export function defaults(): Values {
	return Object.fromEntries(SETTINGS.map((s) => [s.key, s.type === 'int' && s.nullable ? null : s.default]));
}

/** A stored text value → the setting's value, or undefined when it is not valid for the setting. */
export function parseValue(s: Setting, raw: string | null | undefined): number | string | null | undefined {
	if (s.type === 'info') return undefined;
	if (raw === null || raw === undefined || raw === '') return s.type === 'int' && s.nullable ? null : undefined;
	if (s.type === 'choice') return s.options.some((o) => o.value === raw) ? raw : undefined;
	const n = Number(raw);
	return Number.isInteger(n) && n >= s.min && n <= s.max ? n : undefined;
}

export function merge(stored: Record<string, string>): Values {
	const v = defaults();
	for (const s of SETTINGS) {
		const x = parseValue(s, stored[s.key]);
		if (x !== undefined) v[s.key] = x;
	}
	return v;
}

/** a choice of the registry as its value ('08:00', 'home') */
export const str = (v: Values, key: string): string => {
	const x = v[key];
	return typeof x === 'string' ? x : String(SETTING[key].default);
};

export const num = (v: Values, key: string): number => {
	const x = v[key];
	const s = SETTING[key];
	return typeof x === 'number' ? x : s.type === 'int' ? s.default : Number(s.default);
};
