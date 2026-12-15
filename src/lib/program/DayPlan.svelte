<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import MealRow from './MealRow.svelte';
	import ScenarioBar from './ScenarioBar.svelte';
	import { fmt } from '#lib/food.js';
	import type { ProgramDay } from '#lib/health.js';
	import { DAY_TIP, DAY_TYPE_LABEL, timeText, type PlanDay } from '#lib/plan.js';

	/**
	 * Spec 015, steps 3–4: the plan of the day — a dish for every meal with its time (MealRow), the day type's line,
	 * the day's scenario («Выход», «Ночная смена») in one tap; the week is one more tap away.
	 */
	interface Props {
		plan: PlanDay;
		today: string;
		onday: (d: ProgramDay) => void;
	}
	let { plan, today, onday }: Props = $props();

	let busy = $state(false);
	let error = $state<string | null>(null);

	async function scenario(v: Record<string, unknown>) {
		if (busy) return;
		busy = true;
		const r = await fetch('/api/program', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, action: 'scenario', ...v }) }).catch(() => undefined);
		busy = false;
		const j = await r?.json().catch(() => null);
		if (!r?.ok) return void (error = !r ? 'Не сохранилось: нет связи с сервером' : (j?.message ?? 'Не сохранилось'));
		error = null;
		onday(j);
	}
</script>

<section class="card" aria-labelledby="h-plan">
	<div class="head">
		<h2 id="h-plan">План на сегодня</h2>
		<a class="more" href="/program/week?from=program">Неделя<ChevronRight size={16} /></a>
	</div>
	<p class="muted small sub">
		{DAY_TYPE_LABEL[plan.type]} · ≈ {fmt(plan.planKcal)} ккал{plan.kitchenClose ? ` · кухня до ${timeText(plan.kitchenClose)}` : ''}
	</p>
	<p class="small tip">{DAY_TIP[plan.type]}</p>
	<ScenarioBar scenario={plan.scenario} {busy} onset={scenario} />
	{#if error}<p class="err small" role="alert">{error}</p>{/if}
	<ul class="meals">
		{#each plan.meals as m (m.slot)}
			<li><MealRow meal={m} {plan} {today} {onday} /></li>
		{/each}
	</ul>
	<p class="muted small foot">Записанное по плану можно поправить в «<a href="/food">Питании</a>», как любую запись. Продукты на неделю — в «<a href="/food?shop=1">Покупках</a>».</p>
</section>

<style>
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
		margin: 0 0 4px;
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
	.sub,
	.tip {
		margin: 0 0 4px;
	}
	.foot {
		margin: 0;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
	}
	.err {
		font-weight: 600;
	}
	a {
		color: var(--link);
	}
	.meals {
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
	}
	.meals > li + li {
		border-top: 1px solid var(--line);
	}
</style>
