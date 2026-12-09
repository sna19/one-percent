<script lang="ts">
	import Sheet from '#lib/Sheet.svelte';
	import AdviceList from './AdviceList.svelte';
	import { ADVICE_GOALS, fmt, mealOf, type Advice, type AdviceGoal } from '#lib/food.js';
	import type { DateStr } from '#lib/dates.js';

	/**
	 * «Что съесть» in full: a tab for what the day lacks most («Сейчас»), for fibre, protein, potassium, and «Сладкое» —
	 * what to have instead when the evening wants something sweet. Each tab: where the day stands (a bar, and which foods
	 * gave most of it), then the ideas. Opened from the day's card, its chips and the bars of protein, fibre, potassium.
	 */
	interface Props {
		goal: AdviceGoal;
		date: DateStr;
		today: DateStr;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onclose: () => void;
	}
	let { goal: g0, date, today, post, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let goal = $state<AdviceGoal>(g0);
	let advice = $state<Advice | null>(null);
	let failed = $state(false);
	const meal = mealOf(new Date().getHours());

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
		load();
	});
	const pct = (v: number, t: number | null) => (t ? Math.min(100, Math.round((v / t) * 100)) : 0);
</script>

<Sheet title="Что съесть" {onclose} tall>
	<div class="seg" role="tablist" aria-label="Подобрать">
		{#each ADVICE_GOALS as x (x.key)}
			<button role="tab" aria-selected={goal === x.key} class:on={goal === x.key} onclick={() => (goal = x.key)}>{x.label}</button>
		{/each}
	</div>

	{#if advice}
		<h3>{advice.title}</h3>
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
		<AdviceList items={advice.items} {meal} {post} onchange={load} />
	{:else if failed}
		<p class="note">Не загрузилось: нет связи с сервером.</p>
	{:else}
		<p class="note">Подбираю…</p>
	{/if}
</Sheet>

<style>
	.seg {
		display: flex;
		margin: 0 0 8px;
		border-bottom: 1px solid var(--line);
		overflow-x: auto;
		scrollbar-width: none;
	}
	.seg button {
		flex: 1 0 auto;
		min-height: 38px;
		padding: 0 5px;
		border: none;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.seg button.on {
		border-bottom-color: var(--text);
		color: var(--text);
		font-weight: 700;
	}
	h3 {
		margin: 8px 0 6px;
		font-size: 17px;
	}
	.track {
		display: block;
		height: 8px;
		border-radius: 4px;
		background: var(--line);
		overflow: hidden;
	}
	.fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ink-teal);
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
</style>
