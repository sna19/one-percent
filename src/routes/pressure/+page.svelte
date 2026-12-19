<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Stethoscope from '@lucide/svelte/icons/stethoscope';
	import Printer from '@lucide/svelte/icons/printer';
	import Check from '@lucide/svelte/icons/check';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Timer from '@lucide/svelte/icons/timer';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import Minimize2 from '@lucide/svelte/icons/minimize-2';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TopBar from '#lib/TopBar.svelte';
	import Chart from '#lib/pressure/Chart.svelte';
	import ReadingForm from '#lib/pressure/ReadingForm.svelte';
	import DayFactors from '#lib/pressure/DayFactors.svelte';
	import PinnedNotes from '#lib/inbox/PinnedNotes.svelte';
	import { keyOf, nav } from '#lib/nav.svelte.js';
	import { addDays, todayStr } from '#lib/dates.js';
	import { bp, EVENT_PRESETS, effects, inTarget, isVeryHigh, over, periodFrom, PERIODS, sittings, SLOT_LABEL, summary, TARGET, thresholdLabel, valueLabel, type Avg, type BpDay, type BpEvent, type Factor, type FactorValue, type Period, type Reading, type ReadingInput, type Sitting, type Slot } from '#lib/pressure.js';

	/**
	 * «Давление» (owner 7.12.2026): a reading in one go — two numbers and «Записать»; what the day was like in taps;
	 * the trend against the aim (below 130/80 since 11.12.2026) over a period (from the start, a week, a month, a quarter); what goes with
	 * higher numbers; and «Для врача» — the period as a table with the averages, to show or print.
	 * The factors (owner 7.12.2026): «все эти категории можно определять в Настройках… эти корреляции можно было
	 * отследить на графике. Добавлять убирать категории… По-умолчанию будут только те показаны на графике, которые помечу».
	 * The chart (owner 11.12.2026): «возможность открыть на весь экран или свернуть»; the events («начал лекарство»,
	 * a dose, a night shift, a sauna, an illness) as vertical lines on it, future ones waiting for their day.
	 */
	let data = $state<{ readings: Reading[]; days: BpDay[]; factors: Factor[]; values: FactorValue[]; events: BpEvent[] } | null>(null);
	let error = $state<string | null>(null);
	let today = $state(todayStr());
	let saved = $state<{ sys: number; dia: number; slot: Slot; date: string; at: number } | null>(null);
	let openDay = $state<string | null>(null);
	let editing = $state<number | null>(null);
	const doctor = $derived(page.url.searchParams.get('view') === 'doctor');

	const P_KEY = 'pressure-period';
	const S_KEY = 'pressure-slot';
	const C_KEY = 'pressure-chart-open';
	/** the chart folded away, or over the whole screen */
	let chartOpen = $state(true);
	let full = $state(false);
	let screenH = $state(700);
	let period = $state<Period>('all');
	let only = $state<Slot | 'both'>('both');
	const keep = (k: string, v: string) => {
		try {
			localStorage.setItem(k, v);
		} catch {
			/* private mode */
		}
	};

	onMount(() => {
		try {
			period = (localStorage.getItem(P_KEY) as Period) || 'all';
			only = (localStorage.getItem(S_KEY) as Slot) || 'both';
			chartOpen = localStorage.getItem(C_KEY) !== '0';
		} catch {
			/* private mode */
		}
		load().then(() => nav.restore(keyOf(page.url)));
		const wake = () => document.visibilityState === 'visible' && (today = todayStr());
		document.addEventListener('visibilitychange', wake);
		const esc = (e: KeyboardEvent) => e.key === 'Escape' && full && (full = false);
		const resize = () => (screenH = window.innerHeight);
		document.addEventListener('keydown', esc);
		window.addEventListener('resize', resize);
		resize();
		return () => {
			document.removeEventListener('visibilitychange', wake);
			document.removeEventListener('keydown', esc);
			window.removeEventListener('resize', resize);
		};
	});

	async function load() {
		const r = await fetch('/api/pressure').catch(() => undefined);
		if (!r?.ok) return (error = 'Записи не загрузились: нет связи с сервером');
		data = await r.json();
		error = null;
	}
	async function post(body: Record<string, unknown>): Promise<string | null> {
		const r = await fetch('/api/pressure', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
		if (!r) return 'Не сохранилось: нет связи с сервером';
		const j = await r.json().catch(() => null);
		if (!r.ok) return j?.message ?? 'Не сохранилось';
		data = j;
		return null;
	}
	async function add(x: ReadingInput) {
		const e = await post({ action: 'add', ...x });
		if (!e) saved = { sys: x.sys, dia: x.dia, slot: x.slot, date: x.date, at: Date.now() };
		return e;
	}
	function toggleChartOpen() {
		chartOpen = !chartOpen;
		keep(C_KEY, chartOpen ? '1' : '0');
	}
	function toggleFull() {
		full = !full;
		if (full) chartOpen = true;
	}
	/** the page under the full-screen chart does not scroll */
	$effect(() => {
		if (!full) return;
		const o = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = o;
		};
	});

	/** an event: a day (a future one too) and a few words, a preset by one tap */
	let evForm = $state(false);
	let evDate = $state(todayStr());
	let evLabel = $state('');
	let evAll = $state(false);
	const events = $derived(data?.events ?? []);
	/** the period's events and the coming ones, the latest first */
	const listedEvents = $derived(events.filter((e) => e.date >= from).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
	const periodEvents = $derived(events.filter((e) => e.date >= from && e.date <= today));
	async function addEvent(e: Event) {
		e.preventDefault();
		const err = await post({ action: 'event', date: evDate, label: evLabel });
		error = err;
		if (!err) {
			evLabel = '';
			evForm = false;
		}
	}
	const delEvent = (id: number) => post({ action: 'eventDelete', id }).then((e) => (error = e));

	const setDay = (date: string, patch: Record<string, unknown>) => post({ action: 'day', date, ...patch }).then((e) => (error = e));

	const all = $derived(data ? sittings(data.readings) : []);
	const first = $derived(data?.readings.length ? data.readings.reduce((m, r) => (r.date < m ? r.date : m), data.readings[0].date) : null);
	const from = $derived(periodFrom(period, today, first));
	const shown = $derived(all.filter((s) => s.date >= from && s.date <= today && (only === 'both' || s.slot === only)));
	const sum = $derived(summary(all.filter((s) => only === 'both' || s.slot === only), from, today));
	/** the doctors judge home readings by the last week's mean */
	const week = $derived(summary(all.filter((s) => only === 'both' || s.slot === only), addDays(today, -6), today));
	/** the factors in use, in the settings' order; the deleted ones keep only their history */
	const active = $derived((data?.factors ?? []).filter((f) => !f.archivedAt));
	const byId = $derived(new Map((data?.factors ?? []).map((f) => [f.id, f])));
	const values = $derived(data?.values ?? []);
	const valuesByDay = $derived.by(() => {
		const m = new Map<string, Map<number, number>>();
		for (const v of values) m.set(v.date, (m.get(v.date) ?? new Map()).set(v.factorId, v.value));
		return m;
	});
	/** the salt set by «Питание»: day → factor ids */
	const autoByDay = $derived.by(() => {
		const m = new Map<string, Set<number>>();
		for (const v of values) if (v.auto) m.set(v.date, (m.get(v.date) ?? new Set()).add(v.factorId));
		return m;
	});
	/** the shared weight starts from the last weighing before the day (a stepper from 30 kg would be useless) */
	const weightId = $derived((data?.factors ?? []).find((f) => f.source === 'weight')?.id);
	const startOf = (date: string) => {
		const last = weightId === undefined ? undefined : values.findLast((v) => v.factorId === weightId && v.date <= date);
		return last ? new Map([[weightId!, last.value]]) : undefined;
	};
	const notes = $derived(new Map((data?.days ?? []).filter((d) => d.note).map((d) => [d.date, d.note!])));
	/** on the chart: what the settings mark, changed here for the visit */
	let picked = $state<Record<number, boolean>>({});
	const onChart = (f: Factor) => picked[f.id] ?? f.onChart;
	const lanes = $derived(active.filter(onChart));
	/** over the whole screen the plot takes what the header, the chips, the lanes and the legend leave */
	const tallPh = $derived(Math.max(220, screenH - 250 - lanes.length * 22));
	let focusId = $state<number | null>(null);
	const focus = $derived(active.find((f) => f.id === focusId) ?? null);
	function toggleFocus(f: Factor) {
		if (focusId === f.id) return (focusId = null);
		focusId = f.id;
		if (!onChart(f)) picked[f.id] = true;
	}
	function toggleChart(f: Factor) {
		picked[f.id] = !onChart(f);
		if (!picked[f.id] && focusId === f.id) focusId = null;
	}
	const eff = $derived(effects(shown, active, values, from, today));
	const todays = $derived(all.filter((s) => s.date === today));
	/**
	 * Two readings in a row (owner 8.12.2026, from a doctor's advice: «делал по 2 замера подряд»): after the first of a
	 * sitting — a minute's countdown to the second; after the second — their average, which the chart and the table use.
	 */
	const PAUSE = 60;
	const savedSit = $derived(saved ? all.find((s) => s.date === saved!.date && s.slot === saved!.slot) : undefined);
	let now = $state(Date.now());
	const left = $derived(saved ? Math.max(0, PAUSE - Math.floor((now - saved.at) / 1000)) : 0);
	$effect(() => {
		if (!saved || savedSit?.n !== 1) return;
		now = Date.now();
		const t = setInterval(() => {
			now = Date.now();
			if (saved && now - saved.at >= PAUSE * 1000) clearInterval(t);
		}, 1000);
		return () => clearInterval(t);
	});

	/** the days of the period, the latest first: their sittings and notes */
	const rows = $derived.by(() => {
		const inside = (d: string) => d >= from && d <= today;
		const dates = new Set<string>([...shown.map((s) => s.date), ...(data?.days ?? []).map((d) => d.date).filter(inside), ...values.map((v) => v.date).filter(inside)]);
		return [...dates]
			.sort()
			.reverse()
			.map((date) => ({ date, morning: shown.find((s) => s.date === date && s.slot === 'morning'), evening: shown.find((s) => s.date === date && s.slot === 'evening'), text: [dayText(date), notes.get(date) ?? ''].filter(Boolean) }));
	});
	let allRows = $state(false);

	const fmtDay = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
	const dayName = (d: string) => (d === today ? 'Сегодня' : fmtDay.format(new Date(`${d}T00:00:00Z`)).replace('.', ''));
	const fmtDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	const longDate = (d: string) => fmtDate.format(new Date(`${d}T00:00:00Z`)).replace(' г.', '');
	const fmtWd = new Intl.DateTimeFormat('ru', { weekday: 'short', timeZone: 'UTC' });
	const shortDate = (d: string) => `${d.slice(8)}.${d.slice(5, 7)} ${fmtWd.format(new Date(`${d}T00:00:00Z`))}`;
	/** «Кофе: 3 чаш · Волнение: немного · Смена» — every factor noted that day, the deleted ones too (their history stays) */
	const dayText = (date: string) =>
		[...(valuesByDay.get(date) ?? [])]
			.map(([id, v]) => [byId.get(id), v] as const)
			.filter(([f, v]) => f && (f.kind !== 'yesno' || v))
			.sort(([a], [b]) => a!.sortOrder - b!.sortOrder || a!.id - b!.id)
			.map(([f, v]) => (f!.kind === 'yesno' ? f!.name : `${f!.name}: ${valueLabel(f!, v)}`))
			.join(' · ');
	const FACTORS_HREF = '/settings/pressure?from=pressure';
	const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
	const diff = (a: Avg, b: Avg) => `${a.sys - b.sys >= 0 ? '+' : '−'}${Math.abs(a.sys - b.sys)}/${a.dia - b.dia >= 0 ? '+' : '−'}${Math.abs(a.dia - b.dia)}`;

	const sheetDay = $derived(openDay ? { date: openDay, readings: (data?.readings ?? []).filter((r) => r.date === openDay).sort((a, b) => a.time.localeCompare(b.time)) } : null);
</script>

<svelte:head><title>Давление · 1%</title></svelte:head>

{#snippet avgTile(label: string, a: Avg | null)}
	<div class="tile">
		<span class="tl">{label}</span>
		{#if a}
			<b class="num">{bp(a)}</b>
			<small>{a.pulse ? `пульс ${a.pulse} · ` : ''}{a.n} зам.</small>
		{:else}
			<b class="num none">—</b>
		{/if}
	</div>
{/snippet}

{#snippet sitting(s: Sitting | undefined)}
	{#if s}
		<span class="sv num" class:aim={inTarget(s) && !s.invalid} class:grey={s.invalid} title={s.invalid ? 'не в покое — не в средних' : undefined}>{bp(s)}{#if s.invalid}<span class="sr">не в покое</span>{:else if inTarget(s)}<Check size={13} aria-label="в цели" />{/if}{#if s.n > 1}<small class="nn" title="среднее из {s.n} замеров">×{s.n}</small>{/if}</span>
	{:else}
		<span class="sv none">—</span>
	{/if}
{/snippet}

{#snippet cell(s: Sitting | undefined)}
	{#if s}<b class:grey={s.invalid}>{bp(s)}</b><small>{[s.pulse ? `пульс ${s.pulse}` : '', s.time, s.n > 1 ? `ср. из ${s.n}` : '', s.invalid ? 'не в покое, не в средних' : ''].filter(Boolean).join(' · ')}</small>{:else}—{/if}
{/snippet}

{#snippet dayFactors(date: string)}
	{#if active.length}
		<DayFactors factors={active} values={valuesByDay.get(date) ?? new Map()} note={notes.get(date) ?? null} onchange={(p) => setDay(date, p)} start={startOf(date)} auto={autoByDay.get(date)} />
	{:else}
		<p class="muted">Нечего отмечать: <a href={FACTORS_HREF}>добавьте факторы</a>.</p>
	{/if}
{/snippet}

{#snippet periodBar()}
	<div class="filters">
		<div class="seg" role="radiogroup" aria-label="Период">
			{#each PERIODS as p (p.key)}
				<button role="radio" aria-checked={period === p.key} class:on={period === p.key} onclick={() => ((period = p.key), keep(P_KEY, p.key))}>{p.label}</button>
			{/each}
		</div>
		<div class="seg small" role="radiogroup" aria-label="Время дня">
			{#each [['both', 'Все'], ['morning', 'Утро'], ['evening', 'Вечер']] as const as [k, l] (k)}
				<button role="radio" aria-checked={only === k} class:on={only === k} onclick={() => ((only = k), keep(S_KEY, k))}>{l}</button>
			{/each}
		</div>
	</div>
{/snippet}

<main>
	{#if doctor}
		<TopBar help="pressure" title="Для врача" subtitle="{longDate(from)} — {longDate(today)}" back={{ label: 'Давление', href: '/pressure' }}>
			{#snippet actions()}
				<button class="icon" aria-label="Напечатать или сохранить PDF" title="Печать" onclick={() => window.print()}><Printer size={22} /></button>
			{/snippet}
		</TopBar>
		<div class="noprint">{@render periodBar()}</div>
		<section class="card report">
			<h2 class="ptitle">Давление: домашние замеры, {longDate(from)} — {longDate(today)}</h2>
			<p class="muted">Утром и вечером, цель ниже {TARGET.sys}/{TARGET.dia}. Если замеров подряд несколько — среднее. Замеры не в покое (после нагрузки, без 5 минут покоя) показаны, но в средние не входят.</p>
			<table class="avgs">
				<thead><tr><th></th><th>Среднее</th><th>Пульс</th><th>Замеров</th></tr></thead>
				<tbody>
					{#each [['Утро', sum.morning], ['Вечер', sum.evening], ['Всего', sum.all], ['Последние 7 дней', week.all]] as const as [l, a] (l)}
						<tr><th>{l}</th><td class="num">{a ? bp(a) : '—'}</td><td class="num">{a?.pulse ?? '—'}</td><td class="num">{a?.n ?? 0}</td></tr>
					{/each}
				</tbody>
			</table>
			<p class="muted">Дней с двумя замерами: {sum.fullDays} из {sum.days}. В цели: {sum.inTarget} из {sum.sittings} ({pct(sum.inTarget, sum.sittings)}%).</p>
			{#if periodEvents.length}
				<p class="muted">События: {periodEvents.map((e) => `${shortDate(e.date)} — ${e.label}`).join('; ')}.</p>
			{/if}
			<table class="days">
				<thead><tr><th>Дата</th><th>Утро</th><th>Вечер</th><th>День</th></tr></thead>
				<tbody>
					{#each [...rows].reverse() as r (r.date)}
						<tr>
							<td class="dd">{shortDate(r.date)}</td>
							<td class="num">{@render cell(r.morning)}</td>
							<td class="num">{@render cell(r.evening)}</td>
							<td class="f">{r.text.join('; ')}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
	{:else}
		<TopBar help="pressure" title="Давление" subtitle="Цель ниже {TARGET.sys}/{TARGET.dia}" menu={[
				{ label: 'Для врача', icon: Stethoscope, href: '/pressure?view=doctor' },
				{ label: 'Факторы', icon: SlidersHorizontal, href: FACTORS_HREF }
			]}>
			{#snippet actions()}
				<a class="icon" href="/pressure?view=doctor" aria-label="Для врача: таблица за период" title="Для врача"><Stethoscope size={22} /></a>
			{/snippet}
		</TopBar>

		{#if error}<p class="err" role="alert">{error}</p>{/if}

		<!-- 19.12.2026: inbox items marked «Показывать в «Давлении»» — reminders, hypotheses to prove or reject -->
		<PinnedNotes place="pressure" {today} title="Заметки" placeholder="Напоминание или гипотеза…" />

		<section class="card">
			<div class="today">
				<h2>Замер</h2>
				<span class="ts">
					{#each ['morning', 'evening'] as const as s (s)}
						{@const t = todays.find((x) => x.slot === s)}
						<span class:done={!!t}>{SLOT_LABEL[s]}: {#if t}<b class="num">{bp(t)}</b>{#if t.n > 1}<small class="nn" title="среднее из {t.n} замеров">×{t.n}</small>{/if}{:else}—{/if}</span>
					{/each}
				</span>
			</div>
			<ReadingForm onsave={add} />
			{#if saved}
				<p class="saved" role="status">
					Записано: <b class="num">{bp(saved)}</b> · {SLOT_LABEL[saved.slot]} ·
					{#if inTarget(saved)}в цели <Check size={14} />{:else}выше цели на {over(saved)}{/if}
				</p>
				{#if isVeryHigh(saved)}<p class="warn" role="alert">Очень высокое. Посидите спокойно пять минут и измерьте снова; если держится — свяжитесь с врачом.</p>
				{:else if savedSit?.n === 1}
					<p class="second" role="status">
						<Timer size={16} />
						{#if left > 0}<span>Второй замер — через <b class="num">{left} с</b>: сидите спокойно, рука на столе.</span>{:else}<span><b>Пора второй замер</b> — запишите его так же.</span>{/if}
					</p>
				{:else if savedSit && savedSit.n > 1}
					<p class="second" role="status"><Check size={16} /><span>{savedSit.n} замера подряд — в график и таблицу идёт среднее <b class="num">{bp(savedSit)}</b>.</span></p>
				{/if}
			{/if}
		</section>

		<section class="card">
			<h2>Как прошёл день</h2>
			{@render dayFactors(today)}
		</section>

		{@render periodBar()}

		{#if data && !data.readings.length}
			<p class="muted center">Первый замер появится здесь — и график, и средние.</p>
		{:else if data}
			<div class="tiles">
				{@render avgTile(only === 'both' ? 'Среднее' : SLOT_LABEL[only][0].toUpperCase() + SLOT_LABEL[only].slice(1), sum.all)}
				{#if only === 'both'}
					{@render avgTile('Утро', sum.morning)}
					{@render avgTile('Вечер', sum.evening)}
				{/if}
				<div class="tile">
					<span class="tl">В цели</span>
					<b class="num">{pct(sum.inTarget, sum.sittings)}%</b>
					<small>{sum.inTarget} из {sum.sittings}</small>
				</div>
			</div>

			<section class="card chart" class:full role={full ? 'dialog' : undefined} aria-label={full ? 'График давления' : undefined}>
				<div class="chead">
					<h2>График</h2>
					{#if full}<span class="muted fsum">за 7 дней <b class="num">{week.all ? bp(week.all) : '—'}</b></span>{/if}
					<button class="icon sm" aria-label={full ? 'Обычный размер' : 'На весь экран'} title={full ? 'Обычный размер' : 'На весь экран'} onclick={toggleFull}>{#if full}<Minimize2 size={19} />{:else}<Maximize2 size={19} />{/if}</button>
					{#if !full}<button class="icon sm" aria-label={chartOpen ? 'Свернуть график' : 'Развернуть график'} title={chartOpen ? 'Свернуть' : 'Развернуть'} aria-expanded={chartOpen} onclick={toggleChartOpen}><ChevronDown size={20} class={chartOpen ? 'up' : ''} /></button>{/if}
				</div>
				{#if chartOpen || full}
				{#if active.length}
					<div class="chips" role="group" aria-label="Факторы на графике">
						<span class="muted">На графике:</span>
						{#each active as f (f.id)}
							<button class="chip" class:on={onChart(f)} aria-pressed={onChart(f)} onclick={() => toggleChart(f)}>{#if onChart(f)}<Check size={13} />{/if}{f.name}</button>
						{/each}
						<a class="cfg" href={FACTORS_HREF} aria-label="Факторы: настроить" title="Настроить факторы"><SlidersHorizontal size={18} /></a>
					</div>
				{/if}
				<Chart list={shown} factors={lanes} allFactors={active} {values} {notes} {from} to={today} {focus} onfocus={toggleFocus} onday={(d) => ((full = false), (openDay = d))} {events} ph={full ? tallPh : 190} />
				{#if !full}
					<div class="evs">
						<div class="evh">
							<h3>События</h3>
							<button class="icon sm" aria-label="Добавить событие" title="Добавить событие" aria-expanded={evForm} onclick={() => ((evForm = !evForm), (evDate = today))}><Plus size={20} /></button>
						</div>
						{#if evForm}
							<form class="evform" onsubmit={addEvent}>
								<div class="presets" role="group" aria-label="Частые события">
									{#each EVENT_PRESETS as p (p)}
										<button type="button" class="chip" class:on={evLabel === p} aria-pressed={evLabel === p} onclick={() => (evLabel = p)}>{p}</button>
									{/each}
								</div>
								<div class="evrow">
									<input class="evl" bind:value={evLabel} maxlength="60" placeholder="Что: например, «Начал лекарство»" aria-label="Что за событие" required />
									<input class="evd" type="date" bind:value={evDate} aria-label="День события" required />
								</div>
								<button class="add" disabled={!evLabel.trim()}><Check size={16} />Добавить</button>
							</form>
						{/if}
						{#if listedEvents.length}
							<ul class="evlist">
								{#each evAll ? listedEvents : listedEvents.slice(0, 5) as e (e.id)}
									<li>
										<span class="evdate num">{shortDate(e.date)}</span>
										<span class="evlabel">{e.label}{#if e.date > today}<small class="muted">&nbsp;· впереди</small>{/if}</span>
										<button class="icon sm" aria-label="Удалить событие «{e.label}»" title="Удалить" onclick={() => delEvent(e.id)}><Trash2 size={17} /></button>
									</li>
								{/each}
							</ul>
							{#if listedEvents.length > 5}<button class="plain" onclick={() => (evAll = !evAll)}>{evAll ? 'Меньше' : `Все · ${listedEvents.length}`}</button>{/if}
						{:else if !evForm}
							<p class="muted small">Лекарство, смена дозы, ночная смена, баня, болезнь — вертикальной линией на графике. Можно заранее.</p>
						{/if}
					</div>
				{/if}
				{/if}
			</section>

			<section class="card">
				<h2>Что влияет</h2>
				{#if eff.length}
					<ul class="eff">
						{#each eff as e (e.factor.id)}
							{@const f = e.factor}
							<li>
								<button class="erow" class:on={focusId === f.id} aria-pressed={focusId === f.id} onclick={() => toggleFocus(f)}>
									<span class="el">{f.name}</span>
									{#if e.enough && e.with && e.without}
										<span class="ed num" class:flat={e.flat}>{e.flat ? '≈' : diff(e.with, e.without)}</span>
										<span class="ev"><span class="muted">{thresholdLabel(f)}{f.lagDays ? ` и ${f.lagDays} дн. после` : ''}</span> <b class="num">{bp(e.with)}</b> <small>· {e.with.n} дн.</small></span>
										<span class="ev"><span class="muted">остальные дни</span> <b class="num">{bp(e.without)}</b> <small>· {e.without.n} дн.</small></span>
										{#if e.flat}<span class="ev muted">разницы почти нет</span>{/if}
									{:else}
										<span class="ev muted">{thresholdLabel(f)}{f.lagDays ? ` и ${f.lagDays} дн. после` : ''} · мало данных: с ним {e.with?.n ?? 0} дн., без — {e.without?.n ?? 0}</span>
									{/if}
								</button>
							</li>
						{/each}
					</ul>
					<p class="muted small">Среднее по дням «с» и «без» — нужно хотя бы по два дня. Тап по строке — эти дни на графике. Это совпадение, а не доказательство, но так видно, на что смотреть.</p>
				{:else}
					<p class="muted">Факторов нет. <a href={FACTORS_HREF}>Добавьте</a> то, что хотите сравнить с давлением: кофе, сон, смены…</p>
				{/if}
			</section>

			<section class="card">
				<h2>Записи</h2>
				<ul class="rows">
					{#each allRows ? rows : rows.slice(0, 14) as r (r.date)}
						<li>
							<button class="drow" onclick={() => (openDay = r.date)}>
								<span class="dn">{dayName(r.date)}</span>
								{@render sitting(r.morning)}
								{@render sitting(r.evening)}
								<ChevronRight size={16} class="chev" />
								{#if r.text.length}<span class="df">{r.text.join(' · ')}</span>{/if}
							</button>
						</li>
					{/each}
				</ul>
				{#if rows.length > 14}<button class="plain" onclick={() => (allRows = !allRows)}>{allRows ? 'Меньше' : `Все дни · ${rows.length}`}</button>{/if}
				<p class="muted small">Слева утро, справа вечер. Тап по дню — его замеры и отметки.</p>
			</section>
		{/if}
	{/if}
</main>

{#if sheetDay}
	<div class="backdrop" role="presentation" onclick={() => ((openDay = null), (editing = null))}></div>
	<div class="sheet" role="dialog" aria-label="День: {dayName(sheetDay.date)}">
		<header>
			<span class="st">{dayName(sheetDay.date)}</span>
			<button class="done" onclick={() => ((openDay = null), (editing = null))}>Готово</button>
		</header>
		<div class="sbody">
			<ul class="rlist">
				{#each sheetDay.readings as r (r.id)}
					<li>
						{#if editing === r.id}
							<ReadingForm
								initial={r}
								onsave={async (x) => {
									const e = await post({ action: 'update', id: r.id, ...x });
									if (!e) editing = null;
									return e;
								}}
								ondelete={async () => {
									const e = await post({ action: 'delete', id: r.id });
									if (!e) editing = null;
									error = e;
								}}
							/>
						{:else}
							<button class="rrow" onclick={() => (editing = r.id)}>
								<span class="muted">{SLOT_LABEL[r.slot]} {r.time}</span>
								<b class="num">{bp(r)}</b>
								<span class="muted">{[r.pulse ? `пульс ${r.pulse}` : '', r.invalid ? 'не в покое' : ''].filter(Boolean).join(' · ')}</span>
								{#if r.note}<span class="rn">{r.note}</span>{/if}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
			{#if editing === -1}
				<ReadingForm
					date={sheetDay.date}
					onsave={async (x) => {
						const e = await post({ action: 'add', ...x });
						if (!e) editing = null;
						return e;
					}}
				/>
			{:else}
				<button class="plain" onclick={() => (editing = -1)}>+ Замер за этот день</button>
			{/if}
			<h3>Как прошёл день</h3>
			{@render dayFactors(sheetDay.date)}
		</div>
	</div>
{/if}

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
	.card {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 0 0 10px;
		font-size: 17px;
	}
	h3 {
		margin: 18px 0 6px;
		font-size: 15px;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		margin: 8px 0 0;
		font-size: 12px;
	}
	.center {
		text-align: center;
		margin: 24px 0;
	}
	.err {
		color: var(--text);
		font-weight: 600;
	}
	.today {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}
	.today h2 {
		margin-bottom: 8px;
	}
	.ts {
		display: flex;
		gap: 12px;
		font-size: 13px;
		color: var(--muted);
	}
	.ts .done {
		color: var(--text);
	}
	.saved {
		margin: 10px 0 0;
		font-size: 14px;
	}
	.saved :global(svg) {
		vertical-align: -2px;
	}
	.second {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin: 8px 0 0;
		padding: 8px 10px;
		border-radius: 10px;
		background: var(--bg);
		font-size: 14px;
	}
	.second :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--muted);
	}
	.nn {
		margin-left: 2px;
		font-size: 11px;
		font-weight: 400;
		color: var(--muted);
	}
	.warn {
		margin: 8px 0 0;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid var(--text);
		font-size: 14px;
		font-weight: 600;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0 0 12px;
	}
	.seg {
		flex: 1 1 260px;
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--surface);
	}
	.seg.small {
		flex: 1 1 160px;
	}
	.seg button {
		flex: 1;
		min-width: 0;
		min-height: 34px;
		padding: 0 6px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font-size: 13px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--text);
		color: var(--bg);
		font-weight: 700;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		margin: 0 0 12px;
	}
	.tile {
		display: grid;
		gap: 1px;
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--surface);
	}
	.tl {
		font-size: 12px;
		color: var(--muted);
	}
	.tile b {
		font-size: 22px;
	}
	.tile small {
		font-size: 12px;
		color: var(--muted);
	}
	.none {
		color: var(--muted);
		font-weight: 400;
	}
	.eff {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.eff li {
		border-top: 1px solid var(--line);
	}
	.eff li:first-child {
		border-top: none;
	}
	.erow {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 2px 8px;
		width: 100%;
		padding: 8px 6px;
		margin: 0 -6px;
		box-sizing: content-box;
		border: none;
		border-radius: 10px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 14px;
		text-align: left;
		cursor: pointer;
	}
	.erow.on {
		background: color-mix(in srgb, #eda100 16%, transparent);
	}
	.el {
		font-weight: 600;
	}
	.ed {
		grid-row: 1;
		grid-column: 2;
		font-weight: 700;
	}
	.ed.flat {
		color: var(--muted);
	}
	.ev {
		grid-column: 1 / -1;
	}
	.ev small {
		color: var(--muted);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin: 0 0 10px;
		font-size: 13px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		min-height: 32px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.chip.on {
		border-color: var(--text);
		color: var(--text);
		font-weight: 600;
	}
	.cfg {
		display: inline-grid;
		place-items: center;
		width: 36px;
		height: 32px;
		margin-left: auto;
		color: var(--muted);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.grey {
		color: var(--muted);
		font-weight: 400;
	}
	.chead {
		display: flex;
		align-items: center;
		gap: 2px;
		margin: -6px -8px 4px 0;
	}
	.chead h2 {
		margin: 0;
		flex: 1;
	}
	.fsum {
		font-size: 13px;
		margin-right: 6px;
	}
	.icon.sm {
		width: 40px;
		height: 40px;
		flex: none;
		display: inline-grid;
		place-items: center;
		padding: 0;
		border: none;
		border-radius: 10px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.icon.sm :global(.up) {
		transform: rotate(180deg);
	}
	.chart.full {
		position: fixed;
		inset: 0;
		z-index: 40;
		margin: 0;
		border-radius: 0;
		overflow-y: auto;
		padding: calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 14px) calc(env(safe-area-inset-bottom) + 12px) calc(env(safe-area-inset-left) + 14px);
	}
	.evs {
		margin-top: 10px;
		border-top: 1px solid var(--line);
	}
	.evh {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-right: -8px;
	}
	.evh h3 {
		margin: 8px 0 4px;
	}
	.evform {
		display: grid;
		gap: 8px;
		margin: 0 0 8px;
	}
	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.evrow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 8px;
	}
	.evrow input {
		box-sizing: border-box;
		min-width: 0;
		min-height: 40px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.add {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 16px;
		border: none;
		border-radius: 10px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.add:disabled {
		opacity: 0.4;
	}
	.evlist {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.evlist li {
		display: grid;
		grid-template-columns: 5.4em minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
		margin-right: -8px;
		font-size: 14px;
	}
	.evlist li + li {
		border-top: 1px solid var(--line);
	}
	.evdate {
		color: var(--muted);
		font-size: 13px;
	}
	.evlabel {
		overflow-wrap: anywhere;
	}
	.rows,
	.rlist {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li + li,
	.rlist li + li {
		border-top: 1px solid var(--line);
	}
	.drow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 6.2em 6.2em 18px;
		align-items: center;
		gap: 2px 8px;
		width: 100%;
		min-height: 44px;
		padding: 6px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.drow :global(.chev) {
		color: var(--muted);
	}
	.dn {
		font-size: 14px;
	}
	.sv {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-weight: 600;
	}
	.sv.aim :global(svg) {
		color: var(--muted);
	}
	.df {
		grid-column: 1 / -1;
		font-size: 12px;
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	.plain {
		min-height: 40px;
		padding: 0;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.rrow {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 10px;
		width: 100%;
		min-height: 44px;
		padding: 8px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.rrow b {
		font-size: 18px;
	}
	.rn {
		flex-basis: 100%;
		font-size: 13px;
		color: var(--muted);
	}
	.rlist li {
		padding: 2px 0;
	}
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		background: rgb(0 0 0 / 0.35);
	}
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 21;
		max-width: 560px;
		max-height: 86vh;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 8px 16px calc(env(safe-area-inset-bottom) + 12px);
		background: var(--surface);
		border-radius: 16px 16px 0 0;
	}
	.sheet header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
	}
	.st {
		font-weight: 700;
	}
	.done {
		min-height: 44px;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.sbody {
		overflow-y: auto;
	}
	/* «Для врача»: the table to show from the phone or to print */
	.ptitle {
		font-size: 16px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 14px;
	}
	th,
	td {
		padding: 6px 4px;
		border-bottom: 1px solid var(--line);
		text-align: left;
		vertical-align: top;
	}
	thead th {
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	.avgs {
		max-width: 360px;
		margin: 6px 0 8px;
	}
	.days td b {
		display: block;
		font-weight: 600;
	}
	.days td small {
		color: var(--muted);
		font-size: 11px;
	}
	.days td.dd {
		white-space: nowrap;
	}
	.days td.f {
		font-size: 12px;
		color: var(--muted);
	}
	@media print {
		:global(nav.tabbar),
		:global(div.bar),
		:global(.tab-spacer),
		.noprint {
			display: none !important;
		}
		:global(body) {
			background: #fff;
			color: #000;
		}
		main {
			max-width: none;
			padding: 0;
		}
		.card {
			padding: 0;
		}
	}
</style>
