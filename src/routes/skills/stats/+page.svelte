<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import TopBar from '#lib/TopBar.svelte';
	import X from '@lucide/svelte/icons/x';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { backFrom } from '#lib/back.js';
	import { todayStr, type DateStr } from '#lib/dates.js';
	import { colorOf } from '#lib/palette.js';
	import { amountLabel } from '#lib/milestones.js';
	import { habitHorizon } from '#lib/today.js';
	import { STATS, STATS_PERIODS, isStatsPeriod, type Part, type SkillStat, type SkillStats, type StatsPeriod } from '#lib/skillStats.js';

	/**
	 * 11.12.2026 — «Статистика» of a tab of «Навыки» (owner: «что я должен увидеть, какой тренд. Как я должен
	 * управлять статистикой»). One question per block, management by exception as in «Итоги недели»:
	 * — «Держится ли?» — consistency of the plan and the change against the period before;
	 * — «Что решить?» — the skills that moved away from the usual, with what to do about it (on the retro);
	 * — «Куда идёт?» — the share by week (a year — by month) and the smoothed line;
	 * — «Где именно?» — the matrix: a skill per row, the concept's cells (a day, a week, a month);
	 * — «Когда проседает?» — the weekdays.
	 * Controls: the period; a skill (a row) narrows every block to it; a week's bar opens that week.
	 */
	const back = $derived(backFrom(page.url.searchParams));
	const tabParam = $derived(page.url.searchParams.get('tab') ?? 'all');
	const P_KEY = 'skill-stats-period';
	let period = $state<StatsPeriod>('quarter');
	let data = $state<(SkillStats & { name: string }) | null>(null);
	let error = $state<string | null>(null);
	let picked = $state<number | null>(null);
	let moreDecide = $state(false);
	const today = todayStr();

	onMount(() => {
		try {
			const v = localStorage.getItem(P_KEY);
			if (isStatsPeriod(v)) period = v;
		} catch {
			/* private mode */
		}
		const s = Number(page.url.searchParams.get('skill'));
		if (s) picked = s;
		load();
	});
	async function load() {
		const r = await fetch(`/api/skill-stats?tab=${encodeURIComponent(tabParam)}&period=${period}&today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = r?.status === 404 ? 'Такой вкладки больше нет' : 'Статистика не загрузилась: нет связи с сервером');
		data = await r.json();
		error = null;
	}
	function setPeriod(p: StatsPeriod) {
		period = p;
		try {
			localStorage.setItem(P_KEY, p);
		} catch {
			/* private mode */
		}
		load();
	}

	const skill = $derived(data?.skills.find((s) => s.id === picked) ?? null);
	const view: Part | null = $derived(skill ?? data?.all ?? null);
	const before = $derived(STATS_PERIODS.find((p) => p.key === period)!.before);
	const unitWord = $derived(period === 'year' ? 'месяц' : 'неделя');

	const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
	const words = (n: number, one: string, few: string, many: string) =>
		n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many;
	const DAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
	const DAY_LONG = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
	const cvars = (color: string) => {
		const c = colorOf(color);
		return `--c-light:${c.light};--c-dark:${c.dark}`;
	};

	/** «Выше, чем прошлый квартал: было 64%» — compared only with yourself */
	function compare(v: Part): string {
		if (v.prev.share === null) return v.now.share === null ? '' : `Сравнить пока не с чем: за ${before} плана не было.`;
		if (v.delta === null) return `За ${before} было ${pct(v.prev.share)}; сейчас плана не было.`;
		if (Math.abs(v.delta) < STATS.FLAT) return `Как за ${before} (${pct(v.prev.share)}).`;
		return `${v.delta > 0 ? 'Выше' : 'Ниже'}, чем за ${before}: было ${pct(v.prev.share)}.`;
	}
	/** «не пропускай дважды»: how often a miss was followed by a done day */
	function recovery(v: Part): string {
		const { misses, back: b, twice } = v.recovery;
		if (!misses) return v.now.planned ? 'Пропусков не было.' : '';
		const known = b + twice;
		if (!known) return `${misses} ${words(misses, 'пропуск', 'пропуска', 'пропусков')} — следующего занятия ещё не было.`;
		return `После пропуска вернулись ${b} из ${known} раз${twice ? `; пропуск дважды подряд — ${twice}` : ' — ни разу не пропущено дважды'}.`;
	}
	const weakest = (v: Part) => v.weekdays.filter((d) => d.weak).sort((a, b) => (a.share ?? 0) - (b.share ?? 0))[0];

	/** what a skill's numbers ask for — a decision for the retro, never an automatic change */
	function advice(s: SkillStat): string {
		switch (s.status) {
			case 'pause':
				return 'На паузе: в этом периоде не было в плане.';
			case 'new':
				return `Начало: ${s.totalReps} ${words(s.totalReps, 'повторение', 'повторения', 'повторений')}. Сейчас важна регулярность, а не процент.`;
			case 'fading':
				return `Реже, чем раньше: ${pct(s.now.share)} против ${pct(s.prev.share)}. Что мешает — время, место, слишком большой минимум? Решите на ретро.`;
			case 'heavy':
				return `${pct(s.now.share)} плана. Слишком много? Уменьшите минимум или число дней — лучше маленькое, но каждый раз.`;
			case 'solid':
				return `${pct(s.now.share)} плана — держится. Можно усложнить: новая трудная точка в «Сейчас работаю над», а не больше минут.`;
			default:
				return `${pct(s.now.share)} плана — ровно.`;
		}
	}
	const decide = $derived((data?.skills ?? []).filter((s) => s.status === 'fading' || s.status === 'heavy' || s.status === 'solid' || s.status === 'new'));
	const ORDER = { fading: 0, heavy: 1, new: 2, solid: 3, ok: 4, pause: 5 } as const;
	const decideSorted = $derived([...decide].sort((a, b) => ORDER[a.status] - ORDER[b.status]));

	function pick(id: number | null) {
		picked = picked === id ? null : id;
		const u = new URL(page.url.href);
		if (picked) u.searchParams.set('skill', String(picked));
		else u.searchParams.delete('skill');
		replaceState(u, {});
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}
	const arrow = (d: number | null) => (d === null ? '' : Math.abs(d) < STATS.FLAT ? '≈' : d > 0 ? '↑' : '↓');
	const weekHref = (start: DateStr) => `/?tab=week&skills=${tabParam}&start=${start}`;

	// the trend chart: one bar per week (a year — per month), the smoothed line over them
	const W = 340;
	const CH = 120;
	const AX = 26;
	const bw = $derived(view ? (W - AX) / view.trend.length : 0);
	const yv = (v: number) => 8 + (1 - v) * (CH - 8);
	const smoothPath = $derived.by(() => {
		if (!view) return '';
		let path = '';
		view.trend.forEach((t, i) => {
			if (t.smooth === null) return;
			path += `${path ? 'L' : 'M'}${(AX + bw * (i + 0.5)).toFixed(1)},${yv(t.smooth).toFixed(1)}`;
		});
		return path;
	});
	const tickEvery = $derived(view ? Math.ceil(view.trend.length / 6) : 1);

	/** a matrix cell: a day — its depth; a week or a month — the share of its plan; a pause is empty */
	function cellLevel(c: SkillStat['cells'][number]): string {
		if (c.future) return 'future';
		if (period === 'month') return c.value >= 1 ? 'full' : c.value > 0 ? 'half' : c.planned ? 'miss' : 'none';
		if (!c.planned) return c.bonus ? 'extra' : 'none';
		return c.value > 0 ? 'share' : 'zero';
	}
	const cellTitle = (s: SkillStat, i: number) => {
		const c = s.cells[i];
		const b = data!.cells[i];
		if (c.future) return `${b.label}: впереди`;
		if (period === 'month') return `${b.label}: ${c.value >= 1 ? 'норма' : c.value > 0 ? 'минимум' : c.planned ? 'в плане, не сделано' : 'не в плане'}${c.bonus ? ', сверх плана' : ''}`;
		return c.planned ? `${b.label}: ${Math.round(c.value * 100)}% плана${c.bonus ? `, сверх плана ${c.bonus}` : ''}` : c.bonus ? `${b.label}: сверх плана ${c.bonus}` : `${b.label}: пауза`;
	};
</script>

<svelte:head><title>Статистика · 1%</title></svelte:head>

<main>
	<TopBar help="skill-stats" title="Статистика" subtitle={data ? data.name : ''} {back} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	<div class="seg" role="radiogroup" aria-label="Период">
		{#each STATS_PERIODS as p (p.key)}
			<button role="radio" aria-checked={period === p.key} class:on={period === p.key} onclick={() => setPeriod(p.key)}>{p.label}</button>
		{/each}
	</div>

	{#if data && !data.skills.length}
		<p class="muted center">В этой вкладке нет навыков с отметками или планом.</p>
	{:else if data && view}
		{#if skill}
			<div class="picked" style={cvars(skill.color)}>
				<span class="dot"></span>
				<span class="pt"><b>{skill.title}</b>{#if skill.goalTitle !== skill.title}<small>{skill.goalTitle}</small>{/if}</span>
				<button class="icon" aria-label="Все навыки вкладки" title="Все навыки" onclick={() => pick(null)}><X size={20} /></button>
			</div>
		{/if}

		<!-- «Держится ли?» -->
		<section class="card head">
			<div class="big">
				<b class="num">{pct(view.now.share)}</b>
				<span>постоянство<small>по плану {view.now.done} из {view.now.planned}{view.now.bonus ? ` · сверх плана ${view.now.bonus}` : ''}</small></span>
			</div>
			{#if compare(view)}<p>{compare(view)}</p>{/if}
			{#if recovery(view)}<p>{recovery(view)}</p>{/if}
			{#if weakest(view)}
				{@const w = weakest(view)}
				<p>Проседает {DAY_LONG[w.dow]}: {w.done} из {w.planned}.</p>
			{/if}
			{#if skill}
				<p class="adv">{advice(skill)}</p>
				<p class="muted">
					{skill.volume ? `За период: ${amountLabel(skill.volume, skill.unit)}. ` : ''}{skill.daysWithout >= STATS.WITHOUT ? `${skill.daysWithout} дн. без. ` : ''}{habitHorizon(skill.totalReps)}
				</p>
				<div class="acts">
					<a class="btn" href="/settings/practice/{skill.id}?from=today">Открыть навык</a>
					<a class="btn" href="/plan?from=week">Изменить план</a>
				</div>
			{/if}
		</section>

		<!-- «Что решить?» -->
		{#if !skill}
			<section class="card">
				<h2>Что решить</h2>
				{#if decideSorted.length}
					<ul class="decide">
						{#each moreDecide ? decideSorted : decideSorted.slice(0, 3) as s (s.id)}
							<li>
								<button onclick={() => pick(s.id)} style={cvars(s.color)}>
									<span class="dot"></span>
									<span class="dt"><b>{s.title}</b><small>{advice(s)}</small></span>
									<ChevronRight size={16} />
								</button>
							</li>
						{/each}
					</ul>
					{#if decideSorted.length > 3}<button class="plain" onclick={() => (moreDecide = !moreDecide)}>{moreDecide ? 'Меньше' : `ещё ${decideSorted.length - 3}`}</button>{/if}
				{:else}
					<p class="muted">Всё ровно — решать нечего.</p>
				{/if}
			</section>
		{/if}

		<!-- «Куда идёт?» -->
		<section class="card" style={skill ? cvars(skill.color) : ''}>
			<h2>Тренд</h2>
			<ul class="legend" aria-hidden="true">
				<li><i class="sw bar" class:own={!!skill}></i>{unitWord}: доля плана</li>
				<li><i class="sw line"></i>среднее за {STATS.SMOOTH}</li>
				<li><i class="sw pause"></i>пауза</li>
			</ul>
			<svg viewBox="0 0 {W} {CH + 22}" class="trend" role="img" aria-label="Доля плана по {period === 'year' ? 'месяцам' : 'неделям'}">
				{#each [0, 0.5, 1] as g (g)}
					<line class="grid" x1={AX} x2={W} y1={yv(g)} y2={yv(g)} />
					<text class="ax" x={AX - 4} y={yv(g) + 3.5} text-anchor="end">{g * 100}%</text>
				{/each}
				{#each view.trend as t, i (t.key)}
					{@const x = AX + bw * i + 1.5}
					{@const w = Math.max(2, bw - 3)}
					{@const tip = t.future ? `${t.label}: впереди` : t.planned ? `${t.label}: ${t.done} из ${t.planned} (${pct(t.share)})` : `${t.label}: пауза${t.bonus ? `, сверх плана ${t.bonus}` : ''}`}
					{#if period !== 'year' && !t.future}
						<a href={weekHref(t.key)} aria-label="{tip} — открыть неделю">
							<title>{tip}</title>
							<rect class="hit" {x} y="0" width={w} height={CH} />
							{#if t.planned}<rect class="bar" class:own={!!skill} {x} y={yv(t.share ?? 0)} width={w} height={Math.max(1.5, CH - yv(t.share ?? 0))} rx={Math.min(3, w / 2)} />{:else}<rect class="pause" {x} y={CH - 2} width={w} height="2" />{/if}
						</a>
					{:else if !t.future}
						<g role="img" aria-label={tip}>
							<title>{tip}</title>
							{#if t.planned}<rect class="bar" class:own={!!skill} {x} y={yv(t.share ?? 0)} width={w} height={Math.max(1.5, CH - yv(t.share ?? 0))} rx={Math.min(3, w / 2)} />{:else}<rect class="pause" {x} y={CH - 2} width={w} height="2" />{/if}
						</g>
					{/if}
					{#if i % tickEvery === 0}<text class="ax" x={AX + bw * (i + 0.5)} y={CH + 15} text-anchor="middle">{t.label}</text>{/if}
				{/each}
				<path class="smooth" d={smoothPath} />
			</svg>
			{#if period !== 'year'}<p class="muted small">Тап по столбику — эта неделя вкладки.</p>{/if}
		</section>

		<!-- «Где именно?» -->
		<section class="card">
			<h2>По навыкам</h2>
			<ul class="matrix">
				{#each data.skills as s (s.id)}
					<li>
						<button class="mrow" class:on={picked === s.id} aria-pressed={picked === s.id} onclick={() => pick(s.id)} style={cvars(s.color)}>
							<span class="mname"><b>{s.title}</b>{#if s.daysWithout >= STATS.WITHOUT}<small>{s.daysWithout} дн. без</small>{/if}</span>
							<span class="mval num">{pct(s.now.share)}{#if arrow(s.delta)}<small aria-label={s.delta! > 0 ? 'выше прошлого' : s.delta! < 0 ? 'ниже прошлого' : 'как раньше'}>{arrow(s.delta)}</small>{/if}</span>
							<span class="cells" style="--n:{s.cells.length}" aria-hidden="true">
								{#each s.cells as c, i (c.key)}
									<i class="c {cellLevel(c)}" class:planned={period === 'month' && c.planned} style={cellLevel(c) === 'share' ? `--v:${Math.round(15 + c.value * 85)}%` : ''} title={cellTitle(s, i)}></i>
								{/each}
							</span>
						</button>
					</li>
				{/each}
			</ul>
			<p class="muted small">
				{#if period === 'month'}Клетка — день: полная — норма, половина — минимум, пунктир — был в плане.{:else}Клетка — {period === 'year' ? 'месяц' : 'неделя'}: чем темнее, тем больше плана сделано; пустая — пауза.{/if}
				Тап по навыку — вся статистика по нему; стрелка — к прошлому периоду.
			</p>
		</section>

		<!-- «Когда проседает?» -->
		<section class="card" style={skill ? cvars(skill.color) : ''}>
			<h2>Дни недели</h2>
			<div class="wd">
				{#each view.weekdays as d (d.dow)}
					<div class="wdc" class:weak={d.weak} aria-label="{DAY_LONG[d.dow]}: {d.planned ? `${d.done} из ${d.planned}` : 'не было в плане'}">
						<span class="wdbar"><i class:own={!!skill} style="height:{d.share === null ? 0 : Math.max(4, d.share * 100)}%"></i></span>
						<b>{DAYS[d.dow]}</b>
						<small class="num">{d.planned ? `${d.done}/${d.planned}` : '—'}</small>
					</div>
				{/each}
			</div>
			<p class="muted small">Серым — дни, где сделано меньше половины плана: перенесите занятие или оставьте в этот день минимум.</p>
		</section>
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 24px;
	}
	.card {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
		--c: var(--c-light, var(--text));
	}
	@media (prefers-color-scheme: dark) {
		.card,
		.picked,
		.mrow,
		.decide button {
			--c: var(--c-dark, var(--text));
		}
	}
	h2 {
		margin: 0 0 8px;
		font-size: 17px;
	}
	p {
		margin: 6px 0 0;
		font-size: 14px;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 12px;
	}
	.center {
		text-align: center;
		margin: 24px 0;
	}
	.err {
		font-weight: 600;
	}
	.seg {
		display: flex;
		gap: 2px;
		margin: 0 0 12px;
		padding: 2px;
		border-radius: 10px;
		background: var(--surface);
	}
	.seg button {
		flex: 1;
		min-height: 36px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--text);
		color: var(--bg);
		font-weight: 700;
	}
	.picked {
		--c: var(--c-light);
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 0 0 12px;
		padding: 6px 4px 6px 14px;
		border-radius: 14px;
		background: var(--surface);
		box-shadow: inset 0 0 0 1.5px var(--c);
	}
	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--c);
	}
	.pt,
	.dt {
		flex: 1;
		min-width: 0;
		display: grid;
	}
	.pt small,
	.dt small {
		color: var(--muted);
		font-size: 13px;
	}
	.icon {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.big {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.big b {
		font-size: 40px;
		line-height: 1;
	}
	.big span {
		display: grid;
		font-size: 15px;
		font-weight: 600;
	}
	.big small {
		font-weight: 400;
		font-size: 13px;
		color: var(--muted);
	}
	.adv {
		font-weight: 600;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 10px;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		color: var(--text);
		text-decoration: none;
		font-size: 14px;
	}
	.decide,
	.matrix {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.decide li + li,
	.matrix li + li {
		border-top: 1px solid var(--line);
	}
	.decide button {
		--c: var(--c-light);
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 48px;
		padding: 8px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 14px;
		text-align: left;
		cursor: pointer;
	}
	.decide :global(svg) {
		flex: none;
		color: var(--muted);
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
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		margin: 0 0 6px;
		padding: 0;
		list-style: none;
		font-size: 12px;
		color: var(--muted);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.sw {
		display: inline-block;
		width: 12px;
	}
	.sw.bar {
		height: 10px;
		border-radius: 2px;
		background: color-mix(in oklab, var(--text) 30%, transparent);
	}
	.sw.bar.own {
		background: var(--c);
	}
	.sw.line {
		height: 2px;
		background: var(--text);
	}
	.sw.pause {
		height: 2px;
		background: var(--line);
	}
	.trend {
		display: block;
		width: 100%;
		height: auto;
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
	}
	.ax {
		fill: var(--muted);
		font-size: 9.5px;
	}
	.hit {
		fill: transparent;
	}
	.bar {
		fill: color-mix(in oklab, var(--text) 30%, transparent);
	}
	.bar.own {
		fill: var(--c);
	}
	a:hover .bar,
	a:focus-visible .bar {
		fill: color-mix(in oklab, var(--text) 55%, transparent);
	}
	a:hover .bar.own {
		fill: color-mix(in oklab, var(--c) 80%, var(--text));
	}
	.pause {
		fill: var(--line);
	}
	.smooth {
		fill: none;
		stroke: var(--text);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.mrow {
		--c: var(--c-light);
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 4px 8px;
		width: 100%;
		padding: 8px 6px;
		margin: 0 -6px;
		box-sizing: content-box;
		border: none;
		border-radius: 10px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.mrow.on {
		background: color-mix(in oklab, var(--c) 14%, transparent);
	}
	.mname {
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-width: 0;
		font-size: 14px;
	}
	.mname b {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mname small {
		flex: none;
		color: var(--muted);
		font-size: 12px;
	}
	.mval {
		font-weight: 700;
		font-size: 14px;
	}
	.mval small {
		margin-left: 3px;
		color: var(--muted);
		font-weight: 400;
	}
	.cells {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: 2px;
	}
	.c {
		aspect-ratio: 1;
		max-height: 22px;
		border-radius: 3px;
		background: color-mix(in oklab, var(--line) 45%, transparent);
	}
	.c.future {
		background: none;
	}
	.c.miss.planned {
		background: none;
		box-shadow: inset 0 0 0 1px var(--muted);
	}
	.c.half {
		background: color-mix(in oklab, var(--c) var(--half), var(--surface));
	}
	.c.full {
		background: var(--c);
	}
	.c.zero {
		background: none;
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--c) 55%, var(--muted));
	}
	.c.share {
		background: color-mix(in oklab, var(--c) var(--v), var(--surface));
	}
	.c.extra {
		background: radial-gradient(circle, var(--c) 28%, color-mix(in oklab, var(--line) 45%, transparent) 30%);
	}
	.wd {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
	}
	.wdc {
		display: grid;
		justify-items: center;
		gap: 2px;
		font-size: 13px;
	}
	.wdbar {
		display: flex;
		align-items: flex-end;
		width: 100%;
		max-width: 28px;
		height: 70px;
		border-radius: 4px;
		background: color-mix(in oklab, var(--line) 35%, transparent);
	}
	.wdbar i {
		width: 100%;
		border-radius: 4px;
		background: color-mix(in oklab, var(--text) 45%, transparent);
	}
	.wdbar i.own {
		background: var(--c);
	}
	.wdc.weak .wdbar i {
		background: color-mix(in oklab, var(--muted) 45%, transparent);
	}
	.wdc.weak b {
		color: var(--muted);
	}
	.wdc small {
		color: var(--muted);
		font-size: 11px;
	}
</style>
