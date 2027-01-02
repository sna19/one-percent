import { sql } from 'drizzle-orm';
import { integer, primaryKey, real, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';

const createdAt = () =>
	text('created_at')
		.notNull()
		.default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const categories = sqliteTable('categories', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	/** Key from the fixed palette (no red), see src/lib/palette.ts. */
	color: text('color').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

export const goals = sqliteTable('goals', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	title: text('title').notNull(),
	categoryId: integer('category_id')
		.notNull()
		.references(() => categories.id),
	direction: text('direction').notNull().default(''),
	milestoneText: text('milestone_text').notNull().default(''),
	/** Spec 013: the goal's picture — icon (a name from the app's set) | emoji | text (1–3 characters) */
	imageKind: text('image_kind', { enum: ['icon', 'emoji', 'text'] }).notNull().default('text'),
	imageValue: text('image_value').notNull().default(''),
	/** v0.1 uses only 'active'; other statuses come with later specs. */
	status: text('status').notNull().default('active'),
	/**
	 * #30: growth — a goal of growth (practices are skills, milestones, ★ focus); area — a sphere of life (Дом,
	 * Машина, Семья): its practices and one-off deeds are everyday business, no milestones, no focus.
	 */
	kind: text('kind', { enum: ['growth', 'area'] }).notNull().default('growth'),
	/** 9.12.2026: the tab of «Навыки» the goal's skills are on; null — «Остальное» */
	skillTabId: integer('skill_tab_id').references((): AnySQLiteColumn => skillTabs.id),
	/** 9.12.2026: the weekly mini-check — what to try without warming up («абзац без словаря»); '' — «Есть сдвиг?» */
	checkText: text('check_text').notNull().default(''),
	sortOrder: integer('sort_order').notNull().default(0),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

/** 9.12.2026 — the tabs of «Навыки»: groups of goals, the first is the main one; ordered by dragging. */
export const skillTabs = sqliteTable('skill_tabs', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	/** 11.12.2026: the tab's own view of the skills (lib/skins: a view or 'rotate'); null — the common «Вид навыков» */
	skin: text('skin'),
	createdAt: createdAt()
});

/** How a practice is done (Spec 002): the second lens on the main screen. */
export const formats = sqliteTable('formats', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

export const practices = sqliteTable('practices', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	goalId: integer('goal_id')
		.notNull()
		.references(() => goals.id),
	title: text('title').notNull(),
	/** Optional; practices without one form the «Без формата» group. */
	formatId: integer('format_id').references(() => formats.id),
	unit: text('unit').notNull(),
	minDose: real('min_dose').notNull(),
	normDose: real('norm_dose').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	/** Spec 003: usual weekdays for planning, comma-separated 0 (Sun) … 6 (Sat); null = none. */
	defaultDays: text('default_days'),
	/** Spec 005: the practice's standing note, Tiptap JSON; never rendered as HTML. */
	note: text('note'),
	/** Client time of the last note change: the later change wins. */
	noteUpdatedAt: text('note_updated_at'),
	/** Spec 006: show the day note whole on the Today card (title «План дня»). */
	showNoteFull: integer('show_note_full', { mode: 'boolean' }).notNull().default(false),
	/** Spec 006: the day's depth comes from the day note's checklist. */
	checklistMarks: integer('checklist_marks', { mode: 'boolean' }).notNull().default(false),
	/** Task 12: shown first in «Сделать что-то ещё»; does not plan it and does not count for the day. */
	recommended: integer('recommended', { mode: 'boolean' }).notNull().default(false),
	/** #27: the practice's note links are on the «Ссылки» tab; its place among the groups there */
	inLinks: integer('in_links', { mode: 'boolean' }).notNull().default(false),
	linksOrder: integer('links_order').notNull().default(0),
	/**
	 * #24 — a finite practice (a book): its whole volume in the practice's unit; null — endless as before.
	 * Position = volume_start + the amounts marked from volume_since on. «Я на стр. N» moves volume_start so the
	 * position is N now; the marks themselves never change.
	 */
	volumeTotal: real('volume_total'),
	volumeStart: real('volume_start').notNull().default(0),
	volumeSince: text('volume_since'),
	/** the day the volume was gone through; the card then offers «Следующая книга» or «Закончить практику» */
	volumeDoneOn: text('volume_done_on'),
	/** 9.12.2026: a counter (water — a glass a tap): a tap adds this much instead of setting the norm; null — as usual */
	tapStep: real('tap_step'),
	/**
	 * 19.12.2026: the week's target in the practice's unit — «150 мин аэробики в неделю» (WHO); null — none. The skill's
	 * main measure: the week's sum against it, drawn on «Навыки» as a bar with the pace mark.
	 */
	weekTarget: real('week_target'),
	/** 10.12.2026: what the practice works on now — the hard point at the edge of the skill; changed on the retro */
	edge: text('edge').notNull().default(''),
	/** 10.12.2026: the cue — «после утреннего кофе», «если 7:30 — …»; text only, no reminders */
	anchor: text('anchor').notNull().default(''),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

export const entries = sqliteTable(
	'entries',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		practiceId: integer('practice_id')
			.notNull()
			.references(() => practices.id),
		/** Local calendar date, YYYY-MM-DD. */
		date: text('date').notNull(),
		amount: real('amount').notNull(),
		updatedAt: text('updated_at').notNull()
	},
	(t) => [uniqueIndex('entries_practice_date').on(t.practiceId, t.date)]
);

/** Spec 003: one plan per week. A draft works as a plan until it is confirmed. */
export const weekPlans = sqliteTable('week_plans', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** Sunday of the week, YYYY-MM-DD. */
	weekStart: text('week_start').notNull().unique(),
	status: text('status', { enum: ['draft', 'confirmed'] }).notNull().default('draft'),
	/** previous | empty | default | week:<YYYY-MM-DD> | template:<id> */
	source: text('source').notNull(),
	confirmedAt: text('confirmed_at'),
	/** Spec 010: up to three goals the week is planned for, comma-separated ids; only goals in this plan */
	focusGoalIds: text('focus_goal_ids'),
	createdAt: createdAt()
});

export const planItems = sqliteTable(
	'plan_items',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		weekPlanId: integer('week_plan_id')
			.notNull()
			.references(() => weekPlans.id),
		practiceId: integer('practice_id')
			.notNull()
			.references(() => practices.id),
		date: text('date').notNull(),
		/** Spec 006: the day note, Tiptap JSON like the practice note. */
		note: text('note'),
		noteUpdatedAt: text('note_updated_at')
	},
	(t) => [uniqueIndex('plan_items_practice_date').on(t.practiceId, t.date)]
);

export const planTemplates = sqliteTable('plan_templates', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	sortOrder: integer('sort_order').notNull().default(0),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

export const planTemplateItems = sqliteTable(
	'plan_template_items',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		templateId: integer('template_id')
			.notNull()
			.references(() => planTemplates.id),
		practiceId: integer('practice_id')
			.notNull()
			.references(() => practices.id),
		/** 0 (Sun) … 6 (Sat) */
		weekday: integer('weekday').notNull(),
		/** Spec 006: day note kept without ticked boxes. */
		note: text('note')
	},
	(t) => [uniqueIndex('plan_template_items_unique').on(t.templateId, t.practiceId, t.weekday)]
);

/** Small key/value settings, e.g. the soft limit of practices in a plan. */
export const appSettings = sqliteTable('app_settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

/**
 * Spec 008 — «Входящие»: a thought written in one touch, sorted later. Only sorted, never done from here.
 * The text is a note document (Tiptap JSON, like notes). `clientId` makes the offline queue replay safe.
 */
/**
 * Folders of the inbox (owner 30.11.2026): thoughts are grouped, a folder has a name and a picture like a goal's
 * (an icon, an emoji or letters on a palette colour). One level. A deleted folder leaves its items without one.
 */
export const inboxFolders = sqliteTable('inbox_folders', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	imageKind: text('image_kind', { enum: ['icon', 'emoji', 'text'] }).notNull().default('text'),
	imageValue: text('image_value').notNull().default(''),
	color: text('color').notNull().default('slate'),
	createdAt: text('created_at').notNull(),
	updatedAt: text('updated_at').notNull(),
	/** 29.12.2026: «Входящие» (inbox) or «Память» (memory) — one engine, two spaces */
	space: text('space').notNull().default('inbox'),
	/** what a «Память» folder was made for: words (its records have the word's fields), teaching, question, behavior */
	kind: text('kind')
});

export const inboxItems = sqliteTable('inbox_items', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** the folder it lies in; null — «Без папки» */
	folderId: integer('folder_id'),
	clientId: text('client_id').notNull().unique(),
	text: text('text').notNull(),
	createdAt: text('created_at').notNull(),
	updatedAt: text('updated_at').notNull(),
	/** open | done | processed | deleted */
	status: text('status', { enum: ['open', 'done', 'processed', 'deleted'] }).notNull().default('open'),
	closedAt: text('closed_at'),
	/** where it was sorted to, for «История»: «Заметка «Всегда»: Итальянский», «Новая цель: …» */
	target: text('target'),
	/** 19.12.2026 — shown at the top of another screen as well: null or 'pressure' («Давление») */
	showOn: text('show_on'),
	/** 29.12.2026: the space the record is in, as its folder's */
	space: text('space').notNull().default('inbox'),
	/** 2.1.2027 — pinned («Закрепить»): on top of the feed, under «Закреплённые»; when, for their order */
	pinnedAt: text('pinned_at'),
	/** a lost word («Память»): the language it did not come in, where; found — in three languages, a phrase */
	lang: text('lang'),
	situation: text('situation'),
	he: text('he'),
	en: text('en'),
	ru: text('ru'),
	phrase: text('phrase')
});

/**
 * Spec 009 — a milestone: a checkable point of a goal with a date. A goal has at most one open milestone;
 * closed ones are its history. Progress and pace are counted from entries, never stored.
 */
export const milestones = sqliteTable('milestones', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	goalId: integer('goal_id')
		.notNull()
		.references(() => goals.id),
	/** short name for the card line and the flash, up to ~30 characters */
	title: text('title').notNull(),
	/** how to show it is reached — yes or no; note document (Tiptap JSON) or null */
	criterion: text('criterion'),
	/** YYYY-MM-DD; null — no date yet (migrated from the old text field) */
	dueDate: text('due_date'),
	startDate: text('start_date').notNull(),
	/** none | sessions (days with any practice of the goal ≥ min) | amount (sum of amounts in budget_unit) */
	budgetKind: text('budget_kind', { enum: ['none', 'sessions', 'amount'] }).notNull().default('none'),
	budgetUnit: text('budget_unit'),
	budgetTarget: real('budget_target'),
	status: text('status', { enum: ['open', 'achieved', 'missed', 'dropped'] }).notNull().default('open'),
	closedAt: text('closed_at'),
	reviewNote: text('review_note'),
	/** «Позже» on the due-date card: hidden until this date */
	snoozedUntil: text('snoozed_until'),
	createdAt: createdAt()
});

/** Spec 010 — the weekly review is counted from the data; only the retro answer is stored. */
export const weekReviews = sqliteTable('week_reviews', {
	/** Sunday of the reviewed week */
	weekStart: text('week_start').primaryKey(),
	/** «Что изменишь на следующей неделе?» */
	retroText: text('retro_text'),
	/** answered a week later: did it work? yes | partly | no */
	retroResult: text('retro_result', { enum: ['yes', 'partly', 'no'] }),
	viewedAt: text('viewed_at')
});

/**
 * 9.12.2026 — the weekly mini-check of a goal in focus: did the skill move (a test without warming up), and how hard
 * the practice went. With the week's regularity it gives the retro's diagnosis (CONCEPT §4).
 */
export const goalChecks = sqliteTable(
	'goal_checks',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		goalId: integer('goal_id')
			.notNull()
			.references(() => goals.id),
		/** Sunday of the week checked */
		weekStart: text('week_start').notNull(),
		result: text('result', { enum: ['yes', 'partly', 'no'] }),
		feel: text('feel', { enum: ['easy', 'ok', 'hard'] }),
		updatedAt: text('updated_at').notNull()
	},
	(t) => [uniqueIndex('goal_checks_goal_week').on(t.goalId, t.weekStart)]
);

/** #24 — a volume gone through (a book read): kept for the goal's «Пройденный путь». */
export const volumesDone = sqliteTable('volumes_done', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	practiceId: integer('practice_id')
		.notNull()
		.references(() => practices.id),
	goalId: integer('goal_id').notNull(),
	/** what it was — the practice's title at the time */
	label: text('label').notNull(),
	total: real('total').notNull(),
	unit: text('unit').notNull(),
	startedOn: text('started_on').notNull(),
	finishedOn: text('finished_on').notNull()
});

/**
 * #28 — a step: a one-off task of a goal (optionally a part of one of its practices — a precondition,
 * «сначала …»). No dose, no repeat: one box. Done steps go to the goal's «Пройденный путь».
 */
export const steps = sqliteTable('steps', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	goalId: integer('goal_id')
		.notNull()
		.references(() => goals.id),
	practiceId: integer('practice_id').references(() => practices.id),
	title: text('title').notNull(),
	/** a day for it, optional; it shows on «Сегодня» from that day */
	plannedDate: text('planned_date'),
	/** #30: a deadline, optional («до пт»): it shows on «Сегодня» two days before */
	dueDate: text('due_date'),
	/** note document (Tiptap JSON), optional */
	note: text('note'),
	/** the description shown whole on «Сегодня», as a practice's «Показывать заметку дня целиком» */
	showNoteFull: integer('show_note_full', { mode: 'boolean' }).notNull().default(false),
	sortOrder: integer('sort_order').notNull().default(0),
	createdAt: createdAt(),
	doneAt: text('done_at')
});

/**
 * Blood pressure (owner 7.12.2026: «врач сказал замерять два раза в день, утром и вечером, через две недели показать»):
 * each reading as taken; several in one sitting are averaged when shown.
 */
export const bpReadings = sqliteTable('bp_readings', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** the owner's local day */
	date: text('date').notNull(),
	slot: text('slot', { enum: ['morning', 'evening'] }).notNull(),
	/** 'HH:MM', local */
	time: text('time').notNull(),
	sys: integer('sys').notNull(),
	dia: integer('dia').notNull(),
	pulse: integer('pulse'),
	note: text('note'),
	/** after exertion or without five minutes' rest: shown, not averaged (owner 11.12.2026) */
	invalid: integer('invalid', { mode: 'boolean' }).notNull().default(false),
	createdAt: createdAt()
});

/** What happened on a day, as a vertical line on the chart: a medicine begun, a dose changed, a night shift (owner 11.12.2026) */
export const bpEvents = sqliteTable('bp_events', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	date: text('date').notNull(),
	label: text('label').notNull(),
	createdAt: createdAt()
});

/** A day's few words next to its readings; what can be counted lives in the factors below. */
export const bpDays = sqliteTable('bp_days', {
	date: text('date').primaryKey(),
	note: text('note')
});

/**
 * What may go with the pressure (owner 8.12.2026: «искать корреляцию между давлением и разными категориями… их можно
 * определять в настройках: добавлять, удалять, определять границы и вид замера»). Coffee, stress and sleep were the
 * first three; the owner adds his own.
 */
export const bpFactors = sqliteTable('bp_factors', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	/** number — a stepper (cups, hours); scale — named levels 0…n-1; yesno — it was or not */
	kind: text('kind', { enum: ['number', 'scale', 'yesno'] }).notNull(),
	unit: text('unit').notNull().default(''),
	min: real('min').notNull().default(0),
	max: real('max').notNull().default(10),
	step: real('step').notNull().default(1),
	/** scale: the levels' names, JSON array */
	levels: text('levels'),
	/** a day is «with it» when the value is at least (above) or under (below) the threshold */
	direction: text('direction', { enum: ['above', 'below'] }).notNull().default('above'),
	threshold: real('threshold').notNull().default(1),
	/** it acts this many days after too (a night shift — the next days) */
	lagDays: integer('lag_days').notNull().default(0),
	/** shown on the chart unless switched off there */
	onChart: integer('on_chart', { mode: 'boolean' }).notNull().default(true),
	sortOrder: integer('sort_order').notNull().default(0),
	archivedAt: text('archived_at'),
	/**
	 * weight — not its own values: the day's weighing from `body_weights`, the same one «Питание» writes and draws
	 * (owner 11.12.2026: «источник один и на графиках во всех аппликациях — одинаковый»)
	 */
	/** salt — yes on its own on a day whose food in «Питание» went above the sodium limit (Spec 015) */
	source: text('source', { enum: ['weight', 'salt'] }),
	createdAt: createdAt()
});

export const bpFactorValues = sqliteTable(
	'bp_factor_values',
	{
		date: text('date').notNull(),
		factorId: integer('factor_id')
			.notNull()
			.references(() => bpFactors.id),
		value: real('value').notNull()
	},
	(t) => [uniqueIndex('bp_factor_values_day').on(t.date, t.factorId)]
);

/**
 * «Питание» (owner 9.12.2026): what was eaten, the foods of his own, his weight and the profile the targets come from.
 * The catalog of everyday foods is not here: it ships with the app (src/lib/server/food/, USDA FoodData Central).
 */
const nutrientColumns = () => ({
	kcal: real('kcal').notNull(),
	p: real('p'),
	f: real('f'),
	c: real('c'),
	fib: real('fib'),
	sug: real('sug'),
	sat: real('sat'),
	na: real('na'),
	k: real('k'),
	ca: real('ca'),
	fe: real('fe'),
	mg: real('mg'),
	vc: real('vc'),
	vd: real('vd'),
	b12: real('b12'),
	chol: real('chol'),
	alc: real('alc')
});

/** a food of the owner's own (from a package's label): per 100 g or 100 ml */
export const customFoods = sqliteTable('custom_foods', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	brand: text('brand'),
	barcode: text('barcode'),
	/** g — weighed, ml — poured */
	unit: text('unit', { enum: ['g', 'ml'] }).notNull().default('g'),
	...nutrientColumns(),
	/** [{ label, grams }] JSON: «шт» = 30 g, «упаковка» = 200 g */
	portions: text('portions').notNull().default('[]'),
	archivedAt: text('archived_at'),
	createdAt: createdAt()
});

/**
 * An entry of the diary: the food as it was then — its name and its nutrients for the amount eaten are kept, so a
 * food changed later does not rewrite the past. `ref`: 'usda:<fdc id>', 'custom:<id>', or 'quick' (calories only).
 */
export const foodLog = sqliteTable('food_log', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	date: text('date').notNull(),
	meal: text('meal', { enum: ['breakfast', 'lunch', 'dinner', 'snack'] }).notNull(),
	ref: text('ref').notNull(),
	name: text('name').notNull(),
	/** how much in the portion's units: 2 (шт), 150 (г) */
	amount: real('amount').notNull(),
	/** the portion's label, '' for grams */
	portion: text('portion').notNull().default(''),
	/** grams (or ml) eaten; null for a quick entry */
	grams: real('grams'),
	...nutrientColumns(),
	createdAt: createdAt()
});

/**
 * A favourite food (owner 10.12.2026: «пометить избранные продукты, чтобы ими пользоваться постоянно — я их только и
 * ем»): starred, it comes first in «Недавние» and has a tab of its own. `ref` as in the diary.
 */
export const foodFavorites = sqliteTable('food_favorites', {
	ref: text('ref').primaryKey(),
	createdAt: createdAt()
});

/** one weighing a day, the morning's */
export const bodyWeights = sqliteTable('body_weights', {
	date: text('date').primaryKey(),
	kg: real('kg').notNull(),
	createdAt: createdAt()
});

/** the profile the targets come from: one row */
export const foodProfile = sqliteTable('food_profile', {
	id: integer('id').primaryKey(),
	sex: text('sex', { enum: ['m', 'f'] }),
	birthYear: integer('birth_year'),
	heightCm: real('height_cm'),
	activity: real('activity').notNull().default(1.375),
	goalKg: real('goal_kg'),
	paceKg: real('pace_kg').notNull().default(0.5),
	proteinPerKg: real('protein_per_kg').notNull().default(1.5),
	sodiumMg: integer('sodium_mg').notNull().default(2000),
	kcalOverride: integer('kcal_override'),
	updatedAt: createdAt()
});

/**
 * «Что съесть» learns from the owner: a food taken from the advice comes up more, one put off («не сейчас») rests a
 * few days and, put off again and again, comes up less. One row a food (its ref).
 */
export const foodAdvice = sqliteTable('food_advice', {
	ref: text('ref').primaryKey(),
	taken: integer('taken').notNull().default(0),
	skipped: integer('skipped').notNull().default(0),
	/** taken from which button, { goal: times } JSON (10.12.2026): a food taken for the vessels is not pushed on the protein */
	byGoal: text('by_goal').notNull().default('{}'),
	/** not offered before this day */
	restUntil: text('rest_until'),
	updatedAt: createdAt()
});

/**
 * Spec 014 «Программа питания», step 1 (13.12.2026): what the program needs of the owner's health beyond «Питание»'s
 * profile — the weight's milestones, which reminders apply (a medicine, a lab result), when the next tests are. One row.
 * Personal: it lives only in the database, entered on «Профиль здоровья», never in the repository.
 */
export const healthProfile = sqliteTable('health_profile', {
	id: integer('id').primaryKey(),
	/** kg, JSON array, from the start towards the goal: [104, 100, 95, 90] */
	milestones: text('milestones').notNull().default('[]'),
	/** keys of MED_FLAGS (src/lib/health.ts), JSON array */
	medFlags: text('med_flags').notNull().default('[]'),
	/** keys of CONDITION_FLAGS, JSON array */
	conditionFlags: text('condition_flags').notNull().default('[]'),
	nextLabDate: text('next_lab_date'),
	updatedAt: createdAt()
});

/** one lab value: the code from LABS (src/lib/health.ts), its unit as written then */
export const labResults = sqliteTable('lab_results', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	date: text('date').notNull(),
	code: text('code').notNull(),
	value: real('value').notNull(),
	unit: text('unit').notNull(),
	createdAt: createdAt()
});

/**
 * Spec 014, step 2: the owner's hand on a food's tags (the red lines) — a tag added (on) or taken off (off) over the
 * tags found by the food's name. A row only where the hand differs from the name.
 */
export const foodTags = sqliteTable(
	'food_tags',
	{
		ref: text('ref').notNull(),
		tag: text('tag').notNull(),
		on: integer('on', { mode: 'boolean' }).notNull(),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.ref, t.tag] })]
);

/**
 * «Память» (owner 14.12.2026): a word that did not come — what was meant, in which language, where; later the word
 * found in Hebrew, English and Russian and a phrase from his own life. Found, it becomes a card to repeat.
 */
/** «Память» before 29.12.2026: moved into inbox_items (space «memory») at start by `moveMemoryWords`; kept empty. */
export const memoryWords = sqliteTable('memory_words', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** word | teaching | question | behavior (29.12.2026) */
	kind: text('kind').notNull().default('word'),
	date: text('date').notNull(),
	text: text('text').notNull(),
	lang: text('lang', { enum: ['he', 'en', 'ru'] }).notNull(),
	situation: text('situation'),
	he: text('he'),
	en: text('en'),
	ru: text('ru'),
	phrase: text('phrase'),
	foundAt: text('found_at'),
	createdAt: createdAt()
});

/**
 * Spec 014, step 3: a meal of the program's day as it went — only where it differs from the week's template (a dish
 * swapped, eaten, eaten something else). `entryIds` — the journal entries «Съел по плану» wrote, to undo them.
 */
export const planMeals = sqliteTable(
	'plan_meals',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		date: text('date').notNull(),
		slot: text('slot', { enum: ['breakfast', 'lunch', 'dinner', 'snack'] }).notNull(),
		dish: text('dish'),
		status: text('status', { enum: ['planned', 'eaten', 'swapped', 'skipped'] }).notNull().default('planned'),
		fromDish: text('from_dish'),
		entryIds: text('entry_ids').notNull().default('[]'),
		pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
		updatedAt: createdAt()
	},
	(t) => [uniqueIndex('plan_meals_date_slot').on(t.date, t.slot)]
);

/**
 * Spec 015, step 4: a generated week of the program's plan. `seed` turns the dishes of the template's rotation — 0 is
 * the spec's first week, every new week and every «Пересобрать» one more — so weeks differ, and the same week
 * generated again comes out the same.
 */
export const planWeeks = sqliteTable('plan_weeks', {
	start: text('start').primaryKey(),
	seed: integer('seed').notNull().default(0),
	generatedAt: createdAt()
});

/**
 * Spec 015, step 4: a day's scenario of the program — «Выход» (a place, the meal it takes) or «Ночная смена». The
 * plan of the day and of the next meal follows it when read; nothing of the week is rewritten.
 */
export const planDays = sqliteTable('plan_days', {
	date: text('date').primaryKey(),
	scenario: text('scenario', { enum: ['outing', 'night'] }).notNull(),
	place: text('place', { enum: ['bath', 'pizza', 'restaurant', 'guests'] }),
	slot: text('slot', { enum: ['lunch', 'dinner'] }),
	updatedAt: createdAt()
});

// ── «Ссылки» (2.1.2027): a module of its own — folders and links, nothing tied to goals ──

export const linkFolders = sqliteTable('link_folders', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	createdAt: text('created_at').notNull()
});

export const links = sqliteTable('links', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	folderId: integer('folder_id').references(() => linkFolders.id, { onDelete: 'set null' }),
	title: text('title').notNull(),
	url: text('url').notNull(),
	createdAt: text('created_at').notNull()
});
