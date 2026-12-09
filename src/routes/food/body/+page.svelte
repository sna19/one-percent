<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TopBar from '#lib/TopBar.svelte';
	import WeightChart from '#lib/food/WeightChart.svelte';
	import { backFrom } from '#lib/back.js';
	import { addDays, diffDays, todayStr, type DateStr } from '#lib/dates.js';
	import { dayTitle } from '#lib/today.js';
	import { ACTIVITY, fmt, KCAL_PER_KG, PACES, type Body, type Profile, type TrendPoint } from '#lib/food.js';

	/**
	 * «Вес и цели»: the weight's trend over a period, the pace a week and when the goal comes at that pace; the
	 * profile the day's targets come from, and how they are counted — Mifflin–St Jeor × activity less the pace's
	 * deficit, then, after three weeks of food and weighings, the spend from the owner's own numbers.
	 */
	type BodyData = Body & { points: TrendPoint[]; intake: { date: DateStr; kcal: number }[] };
	let today = $state(todayStr());
	let data = $state<BodyData | null>(null);
	let error = $state<string | null>(null);
	let saved = $state(false);
	let kgText = $state('');
	let period = $state<30 | 90 | 0>(90);
	let p = $state<Profile | null>(null);
	let pt = $state<Record<string, string>>({});
	const back = $derived(backFrom(page.url.searchParams, 'food'));

	onMount(() => void load());
	async function load() {
		const r = await fetch(`/api/food/body?today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Не загрузилось: нет связи с сервером');
		data = await r.json();
		p = { ...data!.profile };
		const s = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));
		pt = { birthYear: s(p.birthYear), heightCm: s(p.heightCm), goalKg: s(p.goalKg), proteinPerKg: s(p.proteinPerKg), sodiumMg: s(p.sodiumMg), kcalOverride: s(p.kcalOverride) };
		kgText = s(data!.points.find((x) => x.date === today)?.kg ?? null);
		error = null;
	}
	async function post(body: Record<string, unknown>) {
		const r = await fetch('/api/food', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, ...body }) }).catch(() => undefined);
		if (!r) return 'Не сохранилось: нет связи с сервером';
		if (!r.ok) return ((await r.json().catch(() => null))?.message as string) ?? 'Не сохранилось';
		await load();
		return null;
	}
	const num = (s: string | undefined) => (s && s.trim() ? Number(s.trim().replace(',', '.')) : null);
	async function saveKg(date: DateStr, kg: number | null) {
		error = await post({ action: 'weight', date, kg });
	}
	async function saveProfile() {
		if (!p) return;
		error = await post({ action: 'profile', ...p, birthYear: num(pt.birthYear), heightCm: num(pt.heightCm), goalKg: num(pt.goalKg), proteinPerKg: num(pt.proteinPerKg), sodiumMg: num(pt.sodiumMg), kcalOverride: num(pt.kcalOverride) });
		saved = !error;
		if (saved) setTimeout(() => (saved = false), 2500);
	}

	const first = $derived(data?.points[0]?.date ?? today);
	const from = $derived(period ? addDays(today, -period) : first < today ? first : addDays(today, -30));
	const t = $derived(data?.targets);
	const trend = $derived(data?.trendKg ?? null);
	const toGoal = $derived(trend !== null && p?.goalKg ? Math.round((trend - p.goalKg) * 10) / 10 : null);
	/** at the pace of the last two weeks: the day the trend meets the goal (only while it goes the right way) */
	const eta = $derived.by(() => {
		const w = data?.weeklyKg;
		if (!toGoal || !w || toGoal <= 0 || w >= 0) return null;
		const days = Math.round((toGoal / -w) * 7);
		return days > 3 * 365 ? null : addDays(today, days);
	});
	const last14 = $derived((data?.intake ?? []).filter((x) => x.date >= addDays(today, -13) && x.date <= today && x.kcal > 0));
	const avg7 = $derived.by(() => {
		const xs = (data?.intake ?? []).filter((x) => x.date >= addDays(today, -7) && x.date < today && x.kcal > 0);
		return xs.length ? Math.round(xs.reduce((n, x) => n + x.kcal, 0) / xs.length) : null;
	});
	const recentW = $derived([...(data?.points ?? [])].reverse().slice(0, 10));
	const rate = (x: number | null) => (x === null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), 2)}`);
	const longDay = (d: DateStr) => (d === today ? 'Сегодня' : dayTitle(d));
	const fmtDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
</script>

<svelte:head><title>Вес и цели · 1%</title></svelte:head>

<main>
	<TopBar help="food-body" title="Вес и цели" {back} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data && p && t}
		<section class="card">
			<div class="wrow">
				<label for="kg">Вес сегодня</label>
				<input id="kg" class="num" inputmode="decimal" bind:value={kgText} placeholder="кг" onkeydown={(e) => e.key === 'Enter' && saveKg(today, num(kgText))} />
				<button class="save" onclick={() => saveKg(today, num(kgText))}>Записать</button>
			</div>
		</section>

		<div class="tiles">
			<div class="tile"><span class="tl">Тренд</span><b class="num">{trend === null ? '—' : fmt(trend, 1)}</b><small>кг</small></div>
			<div class="tile"><span class="tl">Темп</span><b class="num">{rate(data.weeklyKg)}</b><small>кг в неделю, за 2 недели</small></div>
			<div class="tile"><span class="tl">До цели</span><b class="num">{toGoal === null ? '—' : fmt(Math.abs(toGoal), 1)}</b><small>{p.goalKg ? `кг до ${fmt(p.goalKg, 1)}` : 'цель не задана'}</small></div>
			<div class="tile"><span class="tl">Цель при этом темпе</span><b class="num small">{eta ? fmtDate.format(new Date(`${eta}T00:00:00Z`)).replace(' г.', '') : '—'}</b><small>{eta ? `через ${Math.round(diffDays(today, eta) / 7)} нед.` : 'нужен тренд вниз'}</small></div>
		</div>

		<section class="card">
			<div class="seg" role="radiogroup" aria-label="Период">
				{#each [[30, 'Месяц'], [90, '3 месяца'], [0, 'Всё']] as const as [k, l] (k)}
					<button role="radio" aria-checked={period === k} class:on={period === k} onclick={() => (period = k)}>{l}</button>
				{/each}
			</div>
			{#if data.points.length}
				<WeightChart points={data.points} {from} to={today} />
			{:else}
				<p class="muted center">Запишите вес — здесь появится его тренд.</p>
			{/if}
			{#if recentW.length}
				<details>
					<summary>Взвешивания</summary>
					<ul class="wl">
						{#each recentW as w (w.date)}
							<li>
								<span>{longDay(w.date)}</span>
								<b class="num">{fmt(w.kg, 1)}</b>
								<span class="muted num">тренд {fmt(w.trend, 1)}</span>
								<button class="icon" onclick={() => saveKg(w.date, null)} aria-label="Удалить взвешивание: {longDay(w.date)}" title="Удалить"><Trash2 size={18} /></button>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</section>

		<section class="card">
			<h2>Норма на день</h2>
			{#if t.kcal}
				<div class="targets num">
					<div><b>{fmt(t.kcal)}</b><small>ккал</small></div>
					<div><b>{fmt(t.p)}</b><small>белки, г</small></div>
					<div><b>{fmt(t.f)}</b><small>жиры, г</small></div>
					<div><b>{fmt(t.c)}</b><small>углеводы, г</small></div>
				</div>
				<p class="how">
					{#if t.source === 'own'}
						Своя норма калорий — из профиля.
					{:else if data.tdeeData}
						Расход по вашим данным за {data.tdeeData.days} дн. — <b>{fmt(t.tdee)}</b> ккал (съеденное и тренд веса); минус {fmt(Math.round((p.paceKg * KCAL_PER_KG) / 7))} ккал на темп {fmt(p.paceKg, 2)} кг/нед.
					{:else}
						Обмен покоя <b>{fmt(t.bmr)}</b> ккал (Миффлин — Сан Жеор) × активность {fmt(p.activity, 3)} = расход <b>{fmt(t.tdee)}</b>; минус {fmt(Math.round((p.paceKg * KCAL_PER_KG) / 7))} ккал на темп {fmt(p.paceKg, 2)} кг/нед. Через 3 недели записей и взвешиваний расход уточнится по вашим данным.
					{/if}
					{#if t.floored}<br /><b>Норма поднята до безопасного минимума</b> — {p.sex === 'f' ? '1200' : '1500'} ккал; меньше — только с врачом.{/if}
				</p>
				<p class="how">Белки — {fmt(p.proteinPerKg, 1)} г на кг {p.goalKg ? 'целевого' : 'текущего'} веса (сохраняют мышцы при похудении), жиры — 30% калорий, углеводы — остальное. Соль — до {fmt((t.na * 2.54) / 1000, 1)} г (натрий {fmt(t.na)} мг), калий — от {fmt(t.k)} мг, клетчатка — от {t.fib} г.</p>
			{:else}
				<p class="how">Заполните пол, год рождения, рост и вес — посчитаю расход и норму.</p>
			{/if}
			{#if avg7 !== null}<p class="how">За прошлую неделю в среднем <b>{fmt(avg7)}</b> ккал в день{t.kcal ? ` — ${avg7 > t.kcal ? 'выше' : 'ниже'} нормы на ${fmt(Math.abs(avg7 - t.kcal))}` : ''}.</p>{/if}
			<p class="how">Дней с записями еды за 2 недели: <b>{last14.length} из 14</b>. Регулярность важнее точности.</p>
		</section>

		<section class="card">
			<h2>Профиль</h2>
			<div class="form">
				<div class="field">
					<span>Пол</span>
					<div class="seg" role="radiogroup" aria-label="Пол">
						<button role="radio" aria-checked={p.sex === 'm'} class:on={p.sex === 'm'} onclick={() => (p!.sex = 'm')}>Мужской</button>
						<button role="radio" aria-checked={p.sex === 'f'} class:on={p.sex === 'f'} onclick={() => (p!.sex = 'f')}>Женский</button>
					</div>
				</div>
				<div class="two">
					<label class="field"><span>Год рождения</span><input inputmode="numeric" bind:value={pt.birthYear} /></label>
					<label class="field"><span>Рост, см</span><input inputmode="decimal" bind:value={pt.heightCm} /></label>
				</div>
				<div class="field">
					<span>Активность</span>
					<div class="act" role="radiogroup" aria-label="Активность">
						{#each ACTIVITY as a (a.value)}
							<button role="radio" aria-checked={p.activity === a.value} class:on={p.activity === a.value} onclick={() => (p!.activity = a.value)}><b>{a.label}</b><small>{a.hint}</small></button>
						{/each}
					</div>
				</div>
				<label class="field"><span>Цель, кг</span><input inputmode="decimal" bind:value={pt.goalKg} /></label>
				<div class="field">
					<span>Темп, кг в неделю</span>
					<div class="seg" role="radiogroup" aria-label="Темп">
						{#each PACES as x (x)}
							<button role="radio" aria-checked={p.paceKg === x} class:on={p.paceKg === x} onclick={() => (p!.paceKg = x)}>{x ? fmt(x, 2) : 'Держать'}</button>
						{/each}
					</div>
					<small class="muted">0,5–0,75 кг в неделю — устойчивый темп; быстрее — больше теряется мышц.</small>
				</div>
				<details>
					<summary>Тонкая настройка</summary>
					<div class="two">
						<label class="field"><span>Белки, г на кг</span><input inputmode="decimal" bind:value={pt.proteinPerKg} /></label>
						<label class="field"><span>Натрий, мг в день</span><input inputmode="numeric" bind:value={pt.sodiumMg} /></label>
						<label class="field wide"><span>Своя норма, ккал (вместо расчёта)</span><input inputmode="numeric" bind:value={pt.kcalOverride} placeholder="пусто — считать" /></label>
					</div>
				</details>
				<button class="primary" onclick={saveProfile}>{saved ? 'Сохранено' : 'Сохранить'}</button>
			</div>
		</section>
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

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
	.num {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted);
	}
	.center {
		text-align: center;
		margin: 24px 0;
	}
	.err {
		font-weight: 600;
	}
	input {
		width: 100%;
		box-sizing: border-box;
		min-height: 44px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.wrow {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.wrow label {
		flex: 1;
		font-weight: 600;
		white-space: nowrap;
	}
	.wrow input {
		width: 6em;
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
	.tile b.small {
		font-size: 17px;
		line-height: 1.6;
	}
	.tile small {
		font-size: 12px;
		color: var(--muted);
	}
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		margin: 0 0 10px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
		min-width: 0;
		min-height: 34px;
		padding: 0 4px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--text);
		color: var(--bg);
		font-weight: 700;
	}
	summary {
		min-height: 40px;
		display: flex;
		align-items: center;
		color: var(--link);
		font-size: 14px;
		cursor: pointer;
	}
	.wl {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.wl li {
		display: grid;
		grid-template-columns: 1fr auto auto 44px;
		align-items: center;
		gap: 10px;
		border-top: 1px solid var(--line);
		font-size: 14px;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.targets {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 6px;
		text-align: center;
	}
	.targets div {
		display: grid;
		padding: 8px 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.targets b {
		font-size: 20px;
	}
	.targets small {
		font-size: 11px;
		color: var(--muted);
	}
	.how {
		margin: 10px 0 0;
		font-size: 13px;
		line-height: 1.45;
		color: var(--muted);
	}
	.how b {
		color: var(--text);
	}
	.form {
		display: grid;
		gap: 12px;
	}
	.field {
		display: grid;
		gap: 4px;
		font-size: 13px;
		color: var(--muted);
	}
	.field .seg {
		margin: 0;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.act {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}
	.act button {
		display: grid;
		gap: 1px;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.act button small {
		font-size: 11px;
		color: var(--muted);
	}
	.act button.on {
		border-color: var(--text);
		box-shadow: inset 0 0 0 1px var(--text);
	}
	.primary {
		min-height: 48px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
</style>
