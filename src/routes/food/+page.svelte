<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Plus from '@lucide/svelte/icons/plus';
	import Scale from '@lucide/svelte/icons/scale';
	import Copy from '@lucide/svelte/icons/copy';
	import Moon from '@lucide/svelte/icons/moon';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TopBar from '#lib/TopBar.svelte';
	import WeekStrip from '#lib/WeekStrip.svelte';
	import FoodPicker from '#lib/food/FoodPicker.svelte';
	import EntrySheet from '#lib/food/EntrySheet.svelte';
	import QuickAdd from '#lib/food/QuickAdd.svelte';
	import FoodTags from '#lib/food/FoodTags.svelte';
	import RedLines from '#lib/food/RedLines.svelte';
	import AdviceCard from '#lib/food/AdviceCard.svelte';
	import AdviceSheet from '#lib/food/AdviceSheet.svelte';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Trophy from '@lucide/svelte/icons/trophy';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import DaySummary from '#lib/food/DaySummary.svelte';
	import { keyOf, nav } from '#lib/nav.svelte.js';
	import { appNum } from '#lib/appSettings.svelte.js';
	import { addDays, toDateStr, todayStr, type DateStr } from '#lib/dates.js';
	import { dayTitle } from '#lib/today.js';
	import { amountText, fmt, isMeal, LIMIT_LABEL, limitState, mealOf, MEALS, NUTRIENTS, PRODUCE_G, saltG, saltText, sum, type AdviceGoal, type AdviceView, type DayData, type Entry, type Meal } from '#lib/food.js';

	/**
	 * «Питание» (owner 9.12.2026: «только когда записываются калории — есть контроль»). The day: what is left of the
	 * calories, protein / fat / carbs against their targets, the salt against its limit — in front, for the blood
	 * pressure — with potassium and fibre; the meals with their foods; the day's weighing. Adding a food is the «+»
	 * of a meal or «Добавить еду» (the meal by the clock); a food eaten before is one more tap.
	 */
	let today = $state(todayStr());
	let day = $state<DateStr>(nav.home.food ?? todayStr());
	let data = $state<DayData | null>(null);
	let error = $state<string | null>(null);
	let picker = $state<Meal | null>(null);
	/** «Что съесть» open on this goal */
	let adviceGoal = $state<AdviceView | null>(null);
	let summary = $state(false);
	let editing = $state<Entry | null>(null);
	let copied = $state<string | null>(null);
	let kgText = $state('');

	/**
	 * The meals' protein, fat and carbs (owner 10.12.2026: «в заголовке каждого нет, сколько белка, углеводов, жиров —
	 * это важно… по нажатию на калории раскрыть»): a tap on a meal's calories opens the line under every meal, and
	 * the choice is kept on the device — one who reads them once reads them every day.
	 */
	/**
	 * Spec 015, step 4: an entry written after the kitchen closed (the program's time; none on a night shift) — a quiet
	 * mark, no reproach. Written that same evening, not a day caught up on later.
	 */
	function late(e: Entry): boolean {
		const close = data?.kitchenClose;
		if (!close || !e.at) return false;
		const d = new Date(e.at);
		const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
		return toDateStr(d) === e.date && hm >= close;
	}

	const MACROS = 'food-meal-macros';
	let macros = $state(false);
	function toggleMacros() {
		macros = !macros;
		try {
			localStorage.setItem(MACROS, macros ? '1' : '');
		} catch {
			/* a private window: until the page is left */
		}
	}

	onMount(() => {
		try {
			macros = !!localStorage.getItem(MACROS);
		} catch {
			/* nothing kept */
		}
		// «Съел другое» of the program's plan (Spec 014, step 3): today's journal with that meal's picker open
		const add = page.url.searchParams.get('add');
		// «Покупки» of the program (Spec 015, step 5): the list opens at once
		const shop = page.url.searchParams.get('shop');
		if (isMeal(add) || shop) {
			day = today;
			history.replaceState(history.state, '', page.url.pathname);
		}
		if (shop) adviceGoal = 'shop';
		load().then(() => {
			if (isMeal(add)) picker = add;
			else nav.restore(keyOf(page.url));
		});
		const wake = () => {
			if (document.visibilityState !== 'visible') return;
			const t = todayStr();
			if (t !== today) {
				if (day === today) day = t;
				today = t;
				load();
			}
		};
		document.addEventListener('visibilitychange', wake);
		return () => document.removeEventListener('visibilitychange', wake);
	});

	async function load() {
		const r = await fetch(`/api/food?date=${day}&today=${today}&hour=${new Date().getHours()}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Дневник не загрузился: нет связи с сервером');
		set(await r.json());
		error = null;
	}
	function set(d: DayData) {
		data = d;
		kgText = d.body.dayKg === null ? '' : String(d.body.dayKg).replace('.', ',');
	}
	async function post(body: Record<string, unknown>): Promise<{ error: string | null; id?: number }> {
		const r = await fetch('/api/food', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date: day, today, hour: new Date().getHours(), ...body }) }).catch(() => undefined);
		if (!r) return { error: 'Не сохранилось: нет связи с сервером' };
		const j = await r.json().catch(() => null);
		if (!r.ok) return { error: j?.message ?? 'Не сохранилось' };
		set(j);
		return { error: null, id: j.id };
	}
	function showDay(d: DateStr) {
		day = d;
		nav.home.food = d;
		copied = null;
		load();
	}

	const t = $derived(data?.body.targets);
	const tot = $derived(data?.totals);
	const eaten = $derived(Math.round(tot?.kcal ?? 0));
	const left = $derived(t?.kcal ? t.kcal - eaten : null);
	const byMeal = $derived(new Map(MEALS.map((m) => [m.key, (data?.entries ?? []).filter((e) => e.meal === m.key)])));
	const saltLimit = $derived((t?.na ?? 2000) * 0.00254);
	const salt = $derived(saltG(tot?.na ?? null) ?? 0);
	const saltState = $derived(limitState(tot?.na ?? 0, t?.na ?? 2000));
	const dayName = (d: DateStr) => (d === today ? 'Сегодня' : d === addDays(today, -1) ? 'Вчера' : dayTitle(d));
	const pct = (a: number | null | undefined, b: number | null | undefined) => (a && b ? Math.min(100, Math.round((a / b) * 100)) : 0);
	/** the ring: the share of the target eaten, a full circle at the target and over it */
	const R = 52;
	const C = 2 * Math.PI * R;
	const ring = $derived(t?.kcal ? Math.min(1, eaten / t.kcal) : 0);
	const dailyOf = (k: (typeof NUTRIENTS)[number]['key'], d: number | null) => (k === 'sat' ? appNum('food.sat_fat') : k === 'sug' ? appNum('food.sugar') : k === 'na' ? (t?.na ?? d) : k === 'k' ? (t?.k ?? d) : k === 'fib' ? (t?.fib ?? d) : k === 'p' ? (t?.p ?? d) : k === 'f' ? (t?.f ?? d) : k === 'c' ? (t?.c ?? d) : k === 'kcal' ? (t?.kcal ?? d) : d);

	async function copyYesterday(meal?: Meal) {
		const r = await post({ action: 'copy', from: addDays(day, -1), meal });
		if (r.error) return void (error = r.error);
		copied = r.id ? `Записано как вчера: ${r.id} ${r.id === 1 ? 'продукт' : r.id < 5 ? 'продукта' : 'продуктов'}` : 'Вчера здесь ничего не записано';
	}
	async function saveKg() {
		const v = kgText.trim().replace(',', '.');
		const r = await post({ action: 'weight', kg: v === '' ? null : Number(v) });
		error = r.error;
	}
	const mealKcal = (m: Meal) => Math.round((byMeal.get(m) ?? []).reduce((n, e) => n + e.kcal, 0));
	const rate = (x: number | null) => (x === null ? null : `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), 2)} кг/нед`);
</script>

<svelte:head><title>Питание · 1%</title></svelte:head>

{#snippet dayNav()}
	{#if data}
		<WeekStrip
			days={data.week.map((w) => ({ date: w.date, done: w.kcal !== null, title: w.kcal === null ? undefined : `${fmt(w.kcal)} ккал` }))}
			selected={day}
			{today}
			onpick={showDay}
			doneWord="записано"
			nudge="Вчера пусто — запишите сегодня хоть что-то"
		/>
	{/if}
{/snippet}

{#snippet barBody(label: string, value: number | null | undefined, target: number | null | undefined, unit: string, d: number, tappable: boolean)}
	<span class="bl">{label}{#if tappable}<Sparkles size={12} />{/if}</span>
	<span class="bv num"><b>{fmt(value ?? 0, d)}</b>{#if target} / {fmt(target, d)}{/if} {unit}</span>
	<span class="track"><span class="fill" style="width: {pct(value, target)}%"></span></span>
{/snippet}

{#snippet bar(label: string, value: number | null | undefined, target: number | null | undefined, unit: string, d = 0, goal: AdviceGoal | null = null)}
	{#if goal && day === today}
		<!-- today a bar opens «Что съесть» for its nutrient -->
		<button class="bar tap" onclick={() => (adviceGoal = goal)} aria-label="{label}: что съесть">{@render barBody(label, value, target, unit, d, true)}</button>
	{:else}
		<div class="bar">{@render barBody(label, value, target, unit, d, false)}</div>
	{/if}
{/snippet}

<main>
	<TopBar help="food" title="Питание" subtitle={dayName(day)} below={dayNav} menu={[
			{ label: 'Вес и цели', icon: Scale, href: '/food/body?from=food' },
			{ label: 'Весь день как вчера', icon: Copy, onclick: () => copyYesterday() },
			{ label: 'Список покупок', icon: ShoppingCart, onclick: () => (adviceGoal = 'shop') }
		]}>
		{#snippet actions()}
			<a class="icon" href="/food/body?from=food" aria-label="Вес и цели" title="Вес и цели"><Scale size={22} /></a>
		{/snippet}
	</TopBar>

	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data && t && tot}
		<section class="card sum">
			<div class="ringbox">
				<svg viewBox="0 0 120 120" class="ring" role="img" aria-label={left === null ? `Съедено ${eaten} ккал` : left >= 0 ? `Осталось ${left} ккал из ${t.kcal}` : `Сверх нормы на ${-left} ккал`}>
					<circle cx="60" cy="60" r={R} class="rt" />
					<circle cx="60" cy="60" r={R} class="rf" class:over={left !== null && left < 0} stroke-dasharray="{C * ring} {C}" transform="rotate(-90 60 60)" />
				</svg>
				<div class="rc">
					{#if left === null}
						<b class="num">{fmt(eaten)}</b><small>ккал съедено</small>
					{:else if left >= 0}
						<b class="num">{fmt(left)}</b><small>осталось</small>
					{:else}
						<b class="num">+{fmt(-left)}</b><small>сверх нормы</small>
					{/if}
				</div>
			</div>
			<div class="kc">
				<div><span class="muted">Норма</span> <b class="num">{t.kcal ? fmt(t.kcal) : '—'}</b></div>
				<div><span class="muted">Съедено</span> <b class="num">{fmt(eaten)}</b></div>
				{#if !t.kcal}<a href="/food/body?from=food" class="setup">Посчитать норму</a>{/if}
			</div>
			<div class="macros">
				{@render bar('Белки', tot.p, t.p, 'г', 0, 'protein')}
				{@render bar('Жиры', tot.f, t.f, 'г')}
				{@render bar('Углеводы', tot.c, t.c, 'г')}
			</div>
		</section>

		<section class="card salt" aria-label="Соль за день">
			<div class="sh">
				<h2>Соль</h2>
				<span class="state {saltState}">
					{#if saltState === 'ok'}<CircleCheck size={16} />{:else}<TriangleAlert size={16} />{/if}{LIMIT_LABEL[saltState]}
				</span>
			</div>
			<div class="sv num"><b>{fmt(salt, 1)}</b> из {fmt(saltLimit, 1)} г <span class="muted">· натрий {fmt(tot.na)} мг</span></div>
			<span class="track big"><span class="fill {saltState}" style="width: {Math.min(100, (salt / saltLimit) * 100)}%"></span></span>
			<div class="pair">
				{@render bar('Калий', tot.k, t.k, 'мг', 0, 'k')}
				{@render bar('Клетчатка', tot.fib, t.fib, 'г', 0, 'fiber')}
			</div>
			<div class="produce">{@render bar('Овощи и фрукты', data.produceG, PRODUCE_G, 'г', 0, 'now')}</div>
			{#if data.entries.length}
				<button class="daysum" onclick={() => (summary = true)}><Trophy size={18} /><span>Итог дня: кто дал больше всего</span><ChevronRight size={18} /></button>
			{/if}
			<details class="all">
				<summary>Все нутриенты и % дневной нормы</summary>
				<table>
					<tbody>
						{#each NUTRIENTS as n (n.key)}
							{@const v = tot[n.key]}
							{@const d = dailyOf(n.key, n.daily)}
							<tr class:sub={n.label[0] === n.label[0].toLowerCase()}>
								<th>{n.label}{n.limit ? ' (предел)' : ''}</th>
								<td class="num">{v === null ? '—' : fmt(v, v < 10 ? 1 : 0)} {n.unit}</td>
								<td class="num muted">{d && v !== null ? `${Math.round((v / d) * 100)}%` : ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<p class="muted small">Нормы: калий и клетчатка — ВОЗ, натрий — по профилю (ESC 2024: меньше 2 г), остальное — дневные нормы для взрослого. Если у продукта нутриент не измерен, он не считается.</p>
			</details>
		</section>

		{#if data.advice}
			<section class="card" aria-label="Что съесть"><AdviceCard advice={data.advice} {post} onopen={(g) => (adviceGoal = g)} /></section>
		{/if}

		<button class="addfood" onclick={() => (picker = mealOf(new Date().getHours()))}><Plus size={20} />Добавить еду</button>
		{#if copied}<p class="note" role="status">{copied}</p>{/if}
		<section class="card quick">
			<QuickAdd quick={data.quick} frequent={data.recent} meal={mealOf(new Date().getHours())} showMeal {post} />
		</section>

		{#each MEALS as m (m.key)}
			{@const list = byMeal.get(m.key) ?? []}
			<section class="card meal">
				<div class="mh">
					<h2>{m.label}</h2>
					{#if list.length}
						<button class="mk num" aria-expanded={macros} onclick={toggleMacros} aria-label="{m.label}: {fmt(mealKcal(m.key))} ккал — {macros ? 'скрыть' : 'показать'} белки, жиры, углеводы" title="Белки, жиры, углеводы">
							{fmt(mealKcal(m.key))} ккал<span class="chev" class:up={macros}><ChevronDown size={15} /></span>
						</button>
					{/if}
					<button class="icon" onclick={() => (picker = m.key)} aria-label="Добавить: {m.label}" title="Добавить"><Plus size={22} /></button>
				</div>
				{#if macros && list.length}
					{@const n = sum(list)}
					<p class="macros num" aria-label="{m.label}: белки {fmt(n.p)} г, жиры {fmt(n.f)} г, углеводы {fmt(n.c)} г">
						<span>Белки <b>{fmt(n.p)}</b> г</span>
						<span>Жиры <b>{fmt(n.f)}</b> г</span>
						<span>Углеводы <b>{fmt(n.c)}</b> г</span>
					</p>
				{/if}
				{#if list.length}
					<ul>
						{#each list as e (e.id)}
							<li>
								<button class="erow" onclick={() => (editing = e)}>
									<span class="en" dir="auto">{e.name}</span>
									<span class="ek num">{fmt(e.kcal)}</span>
									<small class="num">{[e.ref === 'quick' ? 'без продукта' : amountText(e.amount, e.portion, e.grams), saltText(e.na)].filter(Boolean).join(' · ')}{#if e.tags?.length}{' '}<FoodTags tags={e.tags} limit={2} />{/if}{#if e.lines?.length}{' '}<RedLines lines={e.lines} compact />{/if}{#if late(e)}<span class="late"> · <Moon size={12} />после кухни</span>{/if}</small>
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<button class="plain" onclick={() => copyYesterday(m.key)}><Copy size={15} />Как вчера</button>
				{/if}
			</section>
		{/each}

		<section class="card weight">
			<div class="mh">
				<h2>Вес</h2>
				<a class="more" href="/food/body?from=food">График и цели <ChevronRight size={16} /></a>
			</div>
			<div class="wrow">
				<input class="num" inputmode="decimal" bind:value={kgText} placeholder="кг" aria-label="Вес за {dayName(day)}, кг" onkeydown={(e) => e.key === 'Enter' && saveKg()} />
				<button class="save" onclick={saveKg} disabled={kgText.replace(',', '.') === String(data.body.dayKg ?? '')}>Записать</button>
				<span class="muted num">
					{#if data.body.trendKg !== null}тренд {fmt(data.body.trendKg, 1)} кг{/if}{#if data.body.weeklyKg !== null} · {rate(data.body.weeklyKg)}{/if}
				</span>
			</div>
			<p class="muted small">Взвешивайтесь каждое утро — важна не цифра дня, а тренд: вода и соль качают вес на килограмм.</p>
		</section>
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

{#if picker && data}
	<FoodPicker meal={picker} date={day} {today} recent={data.recent} favorites={data.favorites} quick={data.quick} custom={data.custom} {post} onclose={() => (picker = null)} />
{/if}
{#if summary && data}
	<DaySummary title="Итог дня · {dayName(day)}" entries={data.entries} favorites={data.favorites.map((f) => f.ref)} dailyOf={(k) => dailyOf(k, NUTRIENTS.find((n) => n.key === k)!.daily)} {post} onclose={() => (summary = false)} />
{/if}
{#if adviceGoal}
	<AdviceSheet open={adviceGoal} date={day} {today} {post} onclose={() => (adviceGoal = null)} />
{/if}
{#if editing}
	<EntrySheet entry={editing} {post} onclose={() => (editing = null)} />
{/if}

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
	.card {
		--bleed: 14px;
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 0;
		font-size: 17px;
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
		font-weight: 600;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 12px;
		background: none;
		color: var(--text);
		cursor: pointer;
	}
	.icon:disabled {
		opacity: 0.3;
	}
	/* the day's summary: the ring of calories, the numbers beside it, the three macros under */
	.sum {
		display: grid;
		grid-template-columns: 128px 1fr;
		gap: 12px 16px;
		align-items: center;
	}
	.ringbox {
		position: relative;
		width: 128px;
		height: 128px;
	}
	.ring {
		width: 100%;
		height: 100%;
	}
	.rt {
		fill: none;
		stroke: var(--line);
		stroke-width: 10;
	}
	.rf {
		fill: none;
		stroke: var(--ink-teal);
		stroke-width: 10;
		stroke-linecap: round;
		transition: stroke-dasharray 0.4s;
	}
	.rf.over {
		stroke: var(--ink-amber);
	}
	.rc {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		text-align: center;
	}
	.rc b {
		font-size: 26px;
		line-height: 1.1;
	}
	.rc small {
		font-size: 12px;
		color: var(--muted);
	}
	.kc {
		display: grid;
		gap: 6px;
		font-size: 15px;
	}
	.kc b {
		font-size: 18px;
	}
	.setup {
		font-size: 14px;
		color: var(--link);
	}
	.macros {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}
	.bar {
		display: grid;
		gap: 3px;
		min-width: 0;
	}
	/* a bar that opens «Что съесть»: looks the same, answers the tap */
	.bar.tap {
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.bar.tap .bl :global(svg) {
		margin-left: 4px;
		color: var(--ink-amber);
		vertical-align: -1px;
	}
	.bl {
		font-size: 12px;
		color: var(--muted);
	}
	.bv {
		font-size: 13px;
		white-space: nowrap;
	}
	.bv b {
		font-size: 15px;
	}
	.track {
		display: block;
		height: 6px;
		border-radius: 3px;
		background: var(--line);
		overflow: hidden;
	}
	.track.big {
		height: 10px;
		border-radius: 5px;
		margin: 6px 0 12px;
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ink-teal);
	}
	.fill.near {
		background: var(--ink-amber);
	}
	.fill.over {
		background: #d6453d;
	}
	/* salt: in front, with its state in words */
	.sh {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 13px;
		font-weight: 600;
	}
	.state.ok {
		color: var(--muted);
	}
	.state.over :global(svg) {
		color: #d6453d;
	}
	.state.near :global(svg) {
		color: var(--ink-amber);
	}
	.sv {
		margin-top: 6px;
		font-size: 15px;
	}
	.sv b {
		font-size: 26px;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
	.produce {
		margin-top: 10px;
	}
	.daysum {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 44px;
		margin-top: 8px;
		padding: 0;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		text-align: start;
		cursor: pointer;
	}
	.daysum span {
		flex: 1;
	}
	.all summary {
		min-height: 40px;
		display: flex;
		align-items: center;
		margin-top: 8px;
		color: var(--link);
		font-size: 14px;
		cursor: pointer;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 14px;
	}
	th,
	td {
		padding: 5px 2px;
		border-bottom: 1px solid var(--line);
		text-align: left;
		font-weight: 400;
	}
	td {
		text-align: right;
	}
	tr.sub th {
		padding-left: 14px;
		color: var(--muted);
	}
	.addfood {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		width: 100%;
		min-height: 50px;
		margin: 0 0 12px;
		border: none;
		border-radius: 14px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-size: 16px;
		font-weight: 700;
		cursor: pointer;
	}
	.note {
		margin: -4px 0 12px;
		font-size: 14px;
		text-align: center;
	}
	/* the meals */
	.mh {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
	}
	.mh h2 {
		flex: 1;
	}
	/* a meal's calories open its protein, fat and carbs */
	.mk {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		min-height: 36px;
		padding: 0 2px;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 15px;
		cursor: pointer;
	}
	.chev {
		display: inline-flex;
		transition: transform 0.15s;
	}
	.chev.up {
		transform: rotate(180deg);
	}
	.macros {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		margin: 0 0 4px;
		font-size: 13px;
		color: var(--muted);
	}
	.macros b {
		color: var(--text);
	}
	.mh .icon {
		margin: -6px -10px -6px 0;
		color: var(--link);
	}
	.meal ul {
		margin: 4px 0 0;
		padding: 0;
		list-style: none;
	}
	.meal li + li {
		border-top: 1px solid var(--line);
	}
	.erow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 1px 8px;
		width: 100%;
		min-height: 48px;
		padding: 6px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.en {
		overflow-wrap: anywhere;
	}
	.ek {
		font-weight: 600;
	}
	.erow small {
		grid-column: 1 / -1;
		font-size: 12px;
		color: var(--muted);
	}
	.late {
		white-space: nowrap;
	}
	.late :global(svg) {
		vertical-align: -1px;
		margin-right: 2px;
	}
	.plain {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-height: 36px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	/* the weighing */
	.more {
		display: inline-flex;
		align-items: center;
		color: var(--link);
		font-size: 14px;
		text-decoration: none;
	}
	.wrow {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
	}
	.wrow input {
		width: 5.5em;
		min-height: 44px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 18px;
		font-weight: 700;
		text-align: center;
	}
	.save {
		min-height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.save:disabled {
		opacity: 0.4;
	}
	@media (max-width: 380px) {
		.sum {
			grid-template-columns: 112px 1fr;
		}
		.ringbox {
			width: 112px;
			height: 112px;
		}
		.macros {
			gap: 8px;
		}
	}
</style>
