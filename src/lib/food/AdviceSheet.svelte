<script lang="ts">
	import Sheet from '#lib/Sheet.svelte';
	import AdviceList from './AdviceList.svelte';
	import ShopList from './ShopList.svelte';
	import PlaceGuide from './PlaceGuide.svelte';
	import { AIM_INFO } from './mentor.js';
	import { ADVICE_GOALS, fmt, isAim, isoRuns, mealOf, type Advice, type AdviceCheck, type AdviceGoal, type AdviceView } from '#lib/food.js';
	import type { DateStr } from '#lib/dates.js';

	/**
	 * The nutrition mentor: «Подобрать» — what to eat now, for an aim (pressure, vessels, sugar), instead of the sweet,
	 * or for one nutrient; «Купить» — the shopping list; «Вне дома» — what to pick where. An aim shows where the day
	 * stands on it, the ideas, the swaps «вместо → лучше» and its rules. Opened from the day's card, its tiles, its chips
	 * and the bars of protein, fibre, potassium.
	 */
	interface Props {
		open: AdviceView;
		date: DateStr;
		today: DateStr;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onclose: () => void;
	}
	let { open, date, today, post, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let mode = $state<'pick' | 'shop' | 'out'>(open === 'shop' || open === 'out' ? open : 'pick');
	// svelte-ignore state_referenced_locally
	let goal = $state<AdviceGoal>(open === 'shop' || open === 'out' ? 'now' : open);
	let advice = $state<Advice | null>(null);
	let failed = $state(false);
	const meal = mealOf(new Date().getHours());
	const aim = $derived(isAim(goal) ? AIM_INFO[goal] : null);

	let asked = 0;
	async function load() {
		const n = ++asked;
		const r = await fetch(`/api/food/advice?date=${date}&today=${today}&hour=${new Date().getHours()}&goal=${goal}&limit=10`).catch(() => undefined);
		if (n !== asked) return;
		failed = !r?.ok;
		advice = r?.ok ? await r.json() : null;
	}
	$effect(() => {
		void goal;
		if (mode === 'pick') load();
	});
	const pct = (v: number, t: number | null) => (t ? Math.min(100, Math.round((v / t) * 100)) : 0);
	const STATE: Record<AdviceCheck['state'], string> = { good: 'в норме', near: 'близко', over: 'сверх', low: '' };
	const stateText = (c: AdviceCheck) => (c.limit ? STATE[c.state] : c.state === 'good' ? 'хватает' : '');
</script>

<Sheet title="Что съесть" {onclose} tall>
	<div class="seg" role="tablist" aria-label="Ситуация">
		<button role="tab" aria-selected={mode === 'pick'} class:on={mode === 'pick'} onclick={() => (mode = 'pick')}>Подобрать</button>
		<button role="tab" aria-selected={mode === 'shop'} class:on={mode === 'shop'} onclick={() => (mode = 'shop')}>Купить</button>
		<button role="tab" aria-selected={mode === 'out'} class:on={mode === 'out'} onclick={() => (mode = 'out')}>Вне дома</button>
	</div>

	{#if mode === 'shop'}
		<ShopList {today} />
	{:else if mode === 'out'}
		<PlaceGuide />
	{:else}
		<div class="chips" role="radiogroup" aria-label="Для чего">
			{#each ADVICE_GOALS as x (x.key)}
				<button role="radio" aria-checked={goal === x.key} class:on={goal === x.key} onclick={() => (goal = x.key)}>{x.label}</button>
			{/each}
		</div>

		{#if advice && advice.goal === goal}
			<h3>{advice.title}</h3>
			{#if advice.checks.length}
				<ul class="checks">
					{#each advice.checks as c (c.label)}
						<li class={c.state} class:limit={c.limit}>
							<span class="cl">{c.label}{#if stateText(c)}<em>{stateText(c)}</em>{/if}</span>
							<span class="cv num"><b>{fmt(c.value, c.digits)}</b> / {fmt(c.target, c.digits)} {c.unit}</span>
							<span class="track"><span class="fill" style="width: {pct(c.value, c.target)}%"></span></span>
							{#if c.note}<small>{c.note}</small>{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if advice.stat}
				{@const s = advice.stat}
				{#if s.target}
					<span class="track"><span class="fill" style="width: {pct(s.value, s.target)}%"></span></span>
				{:else}
					<p class="sv num"><b>{fmt(s.value)}</b> {s.unit} {s.label.toLowerCase()}</p>
				{/if}
				{#if s.top.length}
					<p class="top">Больше всего дали сегодня: {s.top.map((x) => `${x.name} ${fmt(x.value, x.value < 10 ? 1 : 0)} ${s.unit}`).join(', ')}</p>
				{/if}
			{/if}
			{#if advice.note}<p class="note">{advice.note}</p>{/if}
			<AdviceList items={advice.items} {meal} {post} {goal} onchange={load} />
			{#if aim}
				<h4>Заменить</h4>
				<ul class="swaps">
					{#each aim.swaps as w (w.from)}
						<li><span class="from">{isoRuns(w.from)}</span> → <b>{isoRuns(w.to)}</b><small>{isoRuns(w.why)}</small></li>
					{/each}
				</ul>
				<details class="rules">
					<summary>Правила: {aim.label.toLowerCase()}</summary>
					<ul>
						{#each aim.rules as r (r)}<li>{isoRuns(r)}</li>{/each}
					</ul>
					<p class="src">Источники: {aim.source}. Это общие правила, не замена врачу.</p>
				</details>
			{/if}
		{:else if failed}
			<p class="note">Не загрузилось: нет связи с сервером.</p>
		{:else}
			<p class="note">Подбираю…</p>
		{/if}
	{/if}
</Sheet>

<style>
	.seg {
		display: flex;
		margin: 0 0 10px;
		padding: 2px;
		border-radius: 10px;
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.seg button {
		flex: 1;
		min-height: 36px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--surface);
		font-weight: 700;
		box-shadow: 0 1px 2px color-mix(in srgb, var(--text) 15%, transparent);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 6px;
	}
	.chips button {
		min-height: 34px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 17px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.chips button.on {
		border-color: var(--text);
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	h3 {
		margin: 10px 0 6px;
		font-size: 16px;
	}
	h4 {
		margin: 14px 0 4px;
		font-size: 15px;
	}
	.checks {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px 16px;
		margin: 0 0 4px;
		padding: 0;
		list-style: none;
	}
	.checks li {
		display: grid;
		gap: 2px;
		align-content: start;
	}
	.cl {
		display: flex;
		flex-wrap: wrap;
		column-gap: 6px;
		align-items: baseline;
		font-size: 12px;
		color: var(--muted);
	}
	.cl em {
		font-style: normal;
		font-weight: 600;
		color: var(--ink-teal);
	}
	.near .cl em {
		color: var(--ink-amber);
	}
	.over .cl em {
		color: #d6453d;
	}
	.cv {
		font-size: 13px;
	}
	.cv b {
		font-size: 16px;
	}
	.checks small {
		font-size: 11px;
		color: var(--muted);
	}
	.track {
		display: block;
		height: 6px;
		border-radius: 3px;
		background: var(--line);
		overflow: hidden;
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ink-teal);
	}
	.limit.near .fill {
		background: var(--ink-amber);
	}
	.limit.over .fill {
		background: #d6453d;
	}
	.sv {
		margin: 0;
		font-size: 15px;
	}
	.top,
	.note {
		margin: 6px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	.note {
		color: var(--text);
		margin-bottom: 4px;
	}
	.swaps {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.swaps li {
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
		font-size: 14px;
		line-height: 1.35;
	}
	.swaps li:last-child {
		border-bottom: none;
	}
	.from {
		color: var(--muted);
	}
	.swaps small {
		display: block;
		font-size: 12px;
		color: var(--muted);
	}
	.rules {
		margin-top: 10px;
	}
	.rules summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
	}
	.rules ul {
		margin: 0;
		padding-left: 20px;
		font-size: 14px;
		line-height: 1.4;
	}
	.rules li {
		margin-bottom: 6px;
	}
	.src {
		margin: 6px 0 0;
		font-size: 12px;
		color: var(--muted);
	}
</style>
