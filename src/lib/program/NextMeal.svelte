<script lang="ts">
	import { onMount } from 'svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import MealRow from './MealRow.svelte';
	import { appStr } from '#lib/appSettings.svelte.js';
	import type { ProgramDay } from '#lib/health.js';
	import { timeText, type PlanDay, type PlanMealView } from '#lib/plan.js';

	/**
	 * Spec 015, step 4: «Следующий приём: 12:30 — блюдо» on «Сегодня» with «Съел по плану» and «Заменить» — the
	 * program's guard where the day has no canteen hours (work from home). Shown by the registry: at home (default),
	 * always, or never. The next meal is the first one still planned whose time has not passed by more than 90 minutes;
	 * when none is left, the card is gone.
	 */
	interface Props {
		today: string;
	}
	let { today }: Props = $props();

	let plan = $state<PlanDay | null>(null);
	let now = $state(Date.now());

	const mode = $derived(appStr('today.next_meal'));
	const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
	const next = $derived.by((): PlanMealView | null => {
		if (!plan || mode === 'off' || (mode === 'home' && plan.type !== 'home')) return null;
		const d = new Date(now);
		const at = d.getHours() * 60 + d.getMinutes();
		return plan.meals.find((m) => m.status === 'planned' && minutes(m.time) + 90 >= at) ?? null;
	});

	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(t);
	});
	$effect(() => {
		void today;
		load();
	});
	async function load() {
		if (appStr('today.next_meal') === 'off') return;
		const r = await fetch(`/api/program?today=${today}&plan=1`).catch(() => undefined);
		if (r?.ok) plan = await r.json();
	}
</script>

{#if plan && next}
	<section class="card" aria-labelledby="h-next">
		<div class="head">
			<h2 id="h-next">Следующий приём <span class="num">· {timeText(next.time)}</span></h2>
			<a class="more" href="/program">Программа<ChevronRight size={16} /></a>
		</div>
		<MealRow meal={next} {plan} {today} time={false} onday={(d: ProgramDay) => (plan = d.plan)} />
	</section>
{/if}

<style>
	.card {
		margin: 0 0 12px;
		padding: 10px 14px 4px;
		border-radius: 14px;
		background: var(--surface);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}
	h2 {
		margin: 0;
		font-size: 15px;
	}
	.num {
		font-variant-numeric: tabular-nums;
		font-weight: 400;
		color: var(--muted);
	}
	.more {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		color: var(--muted);
		font-size: 14px;
		text-decoration: none;
	}
</style>
