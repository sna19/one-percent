<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Pin from '@lucide/svelte/icons/pin';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import TopBar from '#lib/TopBar.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import RedLines from '#lib/food/RedLines.svelte';
	import DishOptions from '#lib/program/DishOptions.svelte';
	import ScenarioBar from '#lib/program/ScenarioBar.svelte';
	import WeekSummary from '#lib/program/WeekSummary.svelte';
	import { backFrom } from '#lib/back.js';
	import { addDays, isDateStr, todayStr, weekStart, type DateStr } from '#lib/dates.js';
	import { fmt, type Meal } from '#lib/food.js';
	import { DAY_TYPE_LABEL, dishLines, OUTING_PLACES, SLOT_LABEL, WEEKDAY_SHORT, type PlanMealView, type SwapOption, type WeekPage } from '#lib/plan.js';

	/**
	 * Spec 015, step 4: the week of the program's plan. The generator fills it by the type of each day and the rules of
	 * the week (registry); what it could not meet is said in words on top. A tap on a meal — every dish it may take;
	 * the chosen one is pinned, and «Пересобрать» keeps it. A week begun opens with its summary (step 6).
	 */
	const back = $derived(backFrom(page.url.searchParams, 'program'));
	let today = $state(todayStr());
	let start = $state<DateStr>(weekStart(todayStr()));
	let data = $state<WeekPage | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let picking = $state<{ date: DateStr; meal: PlanMealView } | null>(null);
	let options = $state<SwapOption[] | null>(null);

	onMount(() => {
		const d = page.url.searchParams.get('date');
		if (isDateStr(d)) start = weekStart(d);
		load();
	});

	async function load() {
		today = todayStr();
		const r = await fetch(`/api/program/week?date=${start}&today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Не загрузилось: нет связи с сервером');
		data = await r.json();
		error = null;
	}
	function go(n: number) {
		start = addDays(start, 7 * n);
		data = null;
		load();
	}
	async function post(body: Record<string, unknown>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		const r = await fetch('/api/program/week', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, date: start, ...body }) }).catch(() => undefined);
		busy = false;
		const j = await r?.json().catch(() => null);
		if (!r?.ok) {
			error = !r ? 'Не сохранилось: нет связи с сервером' : (j?.message ?? 'Не сохранилось');
			return false;
		}
		data = j;
		error = null;
		return true;
	}
	async function pick(date: DateStr, meal: PlanMealView) {
		picking = { date, meal };
		options = null;
		const r = await fetch(`/api/program/week?date=${date}&slot=${meal.slot}&today=${today}`).catch(() => undefined);
		options = r?.ok ? await r.json() : [];
	}
	async function choose(code: string | null) {
		if (picking && (await post({ action: 'plan', date: picking.date, slot: picking.meal.slot, code }))) picking = null;
	}

	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' });
	const dayText = (d: DateStr) => fmtDay.format(new Date(`${d}T00:00:00Z`));
	const wd = (d: DateStr) => WEEKDAY_SHORT[new Date(`${d}T00:00:00Z`).getUTCDay()];
	const range = $derived(`${dayText(start)} — ${dayText(addDays(start, 6))}`);
	const placeOf = (p: string | null | undefined) => {
		const l = OUTING_PLACES.find((x) => x.key === p)?.label;
		return l ? `: ${l}` : '';
	};
	const STATUS: Partial<Record<PlanMealView['status'], string>> = { eaten: 'съедено', swapped: 'съедено другое' };
</script>

<svelte:head><title>Неделя · Программа · 1%</title></svelte:head>

<main>
	<TopBar help="program-week" title="Неделя" subtitle={range} {back} menu={[{ label: 'Покупки по плану', icon: ShoppingCart, href: '/food?shop=1' }]}>
		{#snippet actions()}
			<button class="icon" disabled={busy || !data} onclick={() => post({ action: 'regen' })} aria-label="Пересобрать неделю" title="Пересобрать неделю"><RefreshCw size={22} /></button>
		{/snippet}
		{#snippet below()}
			<div class="weeknav">
				<button class="icon" onclick={() => go(-1)} aria-label="Прошлая неделя"><ChevronLeft size={22} /></button>
				{#if start !== weekStart(today)}<button class="link" onclick={() => ((start = weekStart(today)), (data = null), load())}>к текущей неделе</button>{:else}<span></span>{/if}
				<button class="icon" onclick={() => go(1)} aria-label="Следующая неделя"><ChevronRight size={22} /></button>
			</div>
		{/snippet}
	</TopBar>
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data}
		{#if data.start <= today}<WeekSummary summary={data.summary} current={data.start === weekStart(today)} {busy} oncut={() => post({ action: 'cut' })} />{/if}
		<section class="card rules" aria-label="Правила недели">
			{#if data.warnings.length}
				<ul>
					{#each data.warnings as w (w)}<li><TriangleAlert size={16} /><span>{w}</span></li>{/each}
				</ul>
			{:else}
				<p class="ok"><CircleCheck size={16} />Все правила недели выполнены</p>
			{/if}
			<p class="muted small">
				Бобовые, рыба, повторы и калории дня (блюда + запас {fmt(data.reserve)} ккал) — в «<a href="/settings/app">Приложение › Питание и программа</a>».
			</p>
		</section>

		{#each data.days as d (d.date)}
			<section class="card day" class:today={d.date === today} aria-label="{wd(d.date)}, {dayText(d.date)}">
				<div class="head">
					<h2>{wd(d.date)}, {dayText(d.date)}{#if d.date === today}<span class="now">{' · сегодня'}</span>{/if}</h2>
					<span class="muted small num">{DAY_TYPE_LABEL[d.type]} · ≈ {fmt(d.planKcal)} ккал</span>
				</div>
				<ul class="meals">
					{#each d.meals as m (m.slot)}
						{@const open = m.status === 'planned'}
						<li>
							<button class="meal" disabled={!open || !m.dish} onclick={() => pick(d.date, m)}>
								<span class="slot">{SLOT_LABEL[m.slot]}</span>
								<span class="name"
									>{m.dish ? m.dish.name : m.note === 'outing' ? `Выход${placeOf(d.scenario?.place)}` : 'Свободный приём'}{#if m.pinned}<Pin size={14} aria-label="закреплено" />{/if}{#if m.dish}<RedLines lines={dishLines(m.dish)} compact />{/if}</span
								>
								<span class="kcal muted num">{#if !open}{STATUS[m.status]}{:else if m.dish}{fmt(m.dish.n.kcal ?? 0)}{:else}до {fmt(d.freeKcal)}{/if}</span>
							</button>
						</li>
					{/each}
				</ul>
				<ScenarioBar scenario={d.scenario} {busy} tips={false} onset={(v) => post({ action: 'scenario', ...v, date: d.date })} />
			</section>
		{/each}
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

{#if picking}
	{@const cur = picking.meal}
	<Sheet title="{SLOT_LABEL[cur.slot]} · {wd(picking.date)}, {dayText(picking.date)}" onclose={() => (picking = null)}>
		{#if cur.dish}
			<div class="cur">
				<span><b>{cur.dish.name}</b> <span class="muted small num">{fmt(cur.dish.n.kcal ?? 0)} ккал</span></span>
				{#if cur.pinned}
					<button class="link" disabled={busy} onclick={() => choose(null)}><Pin size={16} />Открепить</button>
				{:else}
					<button class="link" disabled={busy} onclick={() => cur.dish && choose(cur.dish.code)}><Pin size={16} />Закрепить</button>
				{/if}
			</div>
		{/if}
		{#if options === null}
			<p class="muted center">Подбираю…</p>
		{:else}
			<p class="muted small">Тап — поставить в план и закрепить: «Пересобрать» его не тронет.</p>
			<DishOptions {options} {busy} onpick={(o) => choose(o.dish.code)} />
		{/if}
	</Sheet>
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
	.card.today {
		box-shadow: inset 0 0 0 2px var(--line);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin: 0 0 4px;
	}
	h2 {
		margin: 0;
		font-size: 16px;
	}
	.now {
		font-weight: 400;
		color: var(--muted);
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.center {
		text-align: center;
		margin: 24px 0;
	}
	.err {
		font-weight: 600;
	}
	a {
		color: var(--link);
	}
	.icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		cursor: pointer;
	}
	.icon:disabled {
		opacity: 0.4;
	}
	.weeknav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: -4px -8px 8px;
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.rules ul {
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	.rules li,
	.ok {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		font-size: 14px;
	}
	.ok {
		margin: 0 0 8px;
	}
	.rules :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--muted);
	}
	.rules p.small {
		margin: 0;
	}
	.meals {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.meals li + li {
		border-top: 1px solid var(--line);
	}
	.meal {
		display: grid;
		grid-template-columns: 72px 1fr auto;
		align-items: baseline;
		gap: 8px;
		width: 100%;
		min-height: 44px;
		padding: 8px 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 15px;
		text-align: left;
		cursor: pointer;
	}
	.meal:disabled {
		cursor: default;
		opacity: 1;
	}
	.meal:disabled .name {
		color: var(--muted);
	}
	.slot {
		font-size: 13px;
		color: var(--muted);
	}
	.name {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}
	.name :global(svg) {
		color: var(--muted);
	}
	.kcal {
		font-size: 13px;
		white-space: nowrap;
	}
	.cur {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 4px 0 8px;
		border-bottom: 1px solid var(--line);
	}
</style>
