<script lang="ts">
	import { onMount } from 'svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Scale from '@lucide/svelte/icons/scale';
	import Utensils from '@lucide/svelte/icons/utensils';
	import ClipboardPlus from '@lucide/svelte/icons/clipboard-plus';
	import Check from '@lucide/svelte/icons/check';
	import ShoppingCart from '@lucide/svelte/icons/shopping-cart';
	import TopBar from '#lib/TopBar.svelte';
	import QuickCapture from '#lib/inbox/QuickCapture.svelte';
	import DayPlan from '#lib/program/DayPlan.svelte';
	import { diffDays, todayStr } from '#lib/dates.js';
	import { fmt } from '#lib/food.js';
	import { LAB, NORM_STATE_LABEL, type NormRow, type ProgramDay } from '#lib/health.js';

	/**
	 * Spec 014 «Программа питания» (owner 13.12.2026: «новая иконка в 1%, но интегрирована с калориями и весом»). Step 1:
	 * the day's fact from «Питание»'s journal against the program's norms, the weight against its milestones, the last
	 * lab values and when the next tests are. Step 3: the plan of the day on top (DayPlan).
	 */
	let capture: QuickCapture;
	let today = $state(todayStr());
	let data = $state<ProgramDay | null>(null);
	let error = $state<string | null>(null);

	onMount(() => void load());
	async function load() {
		today = todayStr();
		const r = await fetch(`/api/program?today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Не загрузилось: нет связи с сервером');
		data = await r.json();
		error = null;
	}

	const pct = (r: NormRow) => (r.norm ? Math.min(100, (r.fact / (r.max ?? r.norm)) * 100) : 0);
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' });
	const dayText = (d: string) => fmtDay.format(new Date(`${d}T00:00:00Z`));
	const labValue = (code: string, v: number) => fmt(v, LAB[code]?.d ?? 1);
	const rate = (x: number | null) => (x === null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), 2)}`);
	const labsIn = $derived(data?.health.nextLabDate ? diffDays(today, data.health.nextLabDate) : null);
</script>

<svelte:head><title>Программа · 1%</title></svelte:head>

<main>
	<TopBar
		help="program"
		title="Программа"
		subtitle="Сегодня"
		onAdd={() => capture.show()}
		menu={[
			{ label: 'Питание', icon: Utensils, href: '/food' },
			{ label: 'Покупки по плану', icon: ShoppingCart, href: '/food?shop=1' },
			{ label: 'Вес и цели', icon: Scale, href: '/food/body?from=program' },
			{ label: 'Профиль здоровья', icon: ClipboardPlus, href: '/program/health?from=program' }
		]}
	>
		{#snippet actions()}
			<a class="icon" href="/program/health?from=program" aria-label="Профиль здоровья" title="Профиль здоровья"><ClipboardPlus size={22} /></a>
		{/snippet}
	</TopBar>
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data}
		<DayPlan plan={data.plan} {today} onday={(d) => (data = d)} />

		<section class="card" aria-labelledby="h-norms">
			<div class="head">
				<h2 id="h-norms">Норма и факт</h2>
				<a class="more" href="/food">Питание<ChevronRight size={16} /></a>
			</div>
			{#if !data.logged}<p class="muted small">Сегодня в «Питании» ещё ничего не записано — факт появится с первой записью.</p>{/if}
			<ul class="rows">
				{#each data.rows as r (r.key)}
					<li>
						<div class="line">
							<span class="label">{r.label}</span>
							<span class="num val"><b>{fmt(r.fact, r.fact < 10 && r.fact % 1 ? 1 : 0)}</b>{r.norm ? ` из ${fmt(r.norm)}` : ''} {r.unit}</span>
						</div>
						{#if r.norm}
							<span class="track" aria-hidden="true"
								><span class="fill {r.kind} {r.state}" style="width: {pct(r)}%"></span>{#if r.max}<span class="tick" style="left: {(r.norm / r.max) * 100}%"></span>{/if}</span
							>
							<div class="note">
								{#if r.state === 'ok'}<CircleCheck size={14} />{:else if r.state === 'over' || (r.state === 'near' && r.kind !== 'reach')}<TriangleAlert size={14} />{/if}
								<span class:strong={r.state === 'over'}>{r.state ? NORM_STATE_LABEL[r.state] : ''}</span><span class="muted"> · {r.note}</span>
							</div>
						{:else}
							<div class="note muted">норма не задана — <a href="/food/body?from=program">Вес и цели</a></div>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="muted small">
				Калории, белок и цель по натрию — из «<a href="/food/body?from=program">Вес и цели</a>»; клетчатка, калий, предел натрия, жиры и сахара — в
				«<a href="/settings/app">Приложение</a>».
			</p>
		</section>

		<section class="card" aria-labelledby="h-weight">
			<div class="head">
				<h2 id="h-weight">Вес</h2>
				<a class="more" href="/food/body?from=program">Вес и цели<ChevronRight size={16} /></a>
			</div>
			<div class="tiles">
				<div class="tile"><span class="tl">Тренд</span><b class="num">{data.weight.trendKg === null ? '—' : fmt(data.weight.trendKg, 1)}</b><small>кг</small></div>
				<div class="tile"><span class="tl">Темп</span><b class="num">{rate(data.weight.weeklyKg)}</b><small>кг в неделю</small></div>
				<div class="tile">
					<span class="tl">Следующая веха</span><b class="num">{data.weight.next === null ? '—' : fmt(data.weight.next, 1)}</b><small
						>{data.weight.left === null ? (data.weight.milestones.length ? 'все пройдены' : 'вехи не заданы') : `ещё ${fmt(data.weight.left, 1)} кг`}</small
					>
				</div>
			</div>
			{#if data.weight.milestones.length}
				<ol class="miles" aria-label="Вехи">
					{#each data.weight.milestones as m (m.kg)}
						<li class:passed={m.passed} class:next={m.kg === data.weight.next}>{#if m.passed}<Check size={13} />{/if}<span class="num">{fmt(m.kg, 1)}</span></li>
					{/each}
				</ol>
			{:else}
				<p class="muted small">Вехи по пути к цели задаются в «<a href="/program/health?from=program">Профиле здоровья</a>».</p>
			{/if}
		</section>

		<section class="card" aria-labelledby="h-labs">
			<div class="head">
				<h2 id="h-labs">Анализы</h2>
				<a class="more" href="/program/health?from=program">Профиль здоровья<ChevronRight size={16} /></a>
			</div>
			{#if data.health.nextLabDate}
				<p class="next">
					Следующая проверка — <b>{dayText(data.health.nextLabDate)}</b>{#if labsIn !== null}<span class="muted"
							>{labsIn > 0 ? ` · через ${labsIn} дн.` : labsIn === 0 ? ' · сегодня' : ` · ${-labsIn} дн. назад`}</span
						>{/if}
				</p>
			{/if}
			{#if data.labs.length}
				<ul class="labs">
					{#each data.labs as l (l.code)}
						<li>
							<span class="ln">{LAB[l.code]?.label ?? l.code}<small class="muted">{dayText(l.date)}</small></span>
							<span class="lv num"
								><span><b>{labValue(l.code, l.value)}</b> <small class="muted">{l.unit}</small></span>{#if l.prev}<small class="muted"
										>{l.value > l.prev.value ? '↑' : l.value < l.prev.value ? '↓' : '='} было {labValue(l.code, l.prev.value)}</small
									>{/if}</span
							>
						</li>
					{/each}
				</ul>
				<p class="muted small">Только для сведения: что значат цифры и какие цели по ним — решает врач.</p>
			{:else}
				<p class="muted small">Анализов пока нет — их можно записать в «<a href="/program/health?from=program">Профиле здоровья</a>».</p>
			{/if}
		</section>
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

<QuickCapture bind:this={capture} />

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
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin: 0 0 8px;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	.more {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		color: var(--muted);
		font-size: 14px;
		text-decoration: none;
	}
	.icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		color: var(--text);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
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
	.rows {
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
		display: grid;
		gap: 12px;
	}
	.line {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 8px;
		margin-bottom: 4px;
	}
	.label {
		font-weight: 600;
	}
	.val {
		font-size: 14px;
		color: var(--muted);
		white-space: nowrap;
	}
	.val b {
		color: var(--text);
		font-size: 16px;
	}
	.track {
		position: relative;
		display: block;
		height: 6px;
		border-radius: 3px;
		background: var(--line);
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ink-teal);
	}
	.fill.limit.near,
	.fill.kcal.near {
		background: var(--ink-amber);
	}
	/* over a limit: amber with stripes and the word «сверх» — no red (Spec 013) */
	.fill.over {
		background: repeating-linear-gradient(135deg, var(--ink-amber) 0 5px, color-mix(in srgb, var(--ink-amber) 60%, transparent) 5px 9px);
	}
	.fill.reach.short {
		background: var(--ink-slate);
	}
	/* sodium: the target inside the bar, the bar's end is the upper limit */
	.tick {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		background: var(--text);
		opacity: 0.55;
		border-radius: 1px;
	}
	.note {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 4px;
		font-size: 13px;
	}
	.note :global(svg) {
		flex: none;
		color: var(--muted);
	}
	.strong {
		font-weight: 700;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		margin: 0 0 10px;
	}
	.tile {
		display: grid;
		gap: 2px;
		padding: 8px 10px;
		border-radius: 10px;
		background: var(--bg);
	}
	.tl,
	.tile small {
		font-size: 12px;
		color: var(--muted);
	}
	.tile b {
		font-size: 20px;
	}
	.miles {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.miles li {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		min-height: 30px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 999px;
		font-size: 14px;
	}
	.miles li.passed {
		background: var(--bg);
		color: var(--muted);
	}
	.miles li.next {
		border-color: var(--text);
		font-weight: 700;
	}
	.next {
		margin: 0 0 8px;
	}
	.labs {
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
		font-size: 15px;
	}
	.labs li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		padding: 7px 0;
	}
	.labs li + li {
		border-top: 1px solid var(--line);
	}
	.ln,
	.lv {
		display: grid;
		gap: 1px;
	}
	.lv {
		text-align: right;
		white-space: nowrap;
	}
	.ln small,
	.lv small {
		font-size: 12px;
	}
</style>
