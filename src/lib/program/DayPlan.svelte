<script lang="ts">
	import { slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Plus from '@lucide/svelte/icons/plus';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Sheet from '#lib/Sheet.svelte';
	import RedLines from '#lib/food/RedLines.svelte';
	import { fmt, type Meal } from '#lib/food.js';
	import type { ProgramDay } from '#lib/health.js';
	import { DAY_TYPE_LABEL, SLOT_LABEL, type DishView, type PlanDay, type PlanMealView, type SwapOption } from '#lib/plan.js';
	import type { FoodTag } from '#lib/redlines.js';

	/**
	 * Spec 014, step 3: the plan of the day — a dish for every meal. «Съел по плану» writes the dish's foods to
	 * «Питание» in one tap; «Заменить» offers dishes of the same meal with about as many calories (one tap writes the
	 * chosen one), or «Съел другое» — to «Питание», to write what it was; an eaten meal goes back to the plan by «↶».
	 */
	interface Props {
		plan: PlanDay;
		today: string;
		onday: (d: ProgramDay) => void;
	}
	let { plan, today, onday }: Props = $props();

	let open = $state<Meal | null>(null);
	let swapping = $state<PlanMealView | null>(null);
	let options = $state<SwapOption[] | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const linesOf = (d: DishView): FoodTag[] => [...new Set(d.items.flatMap((i) => i.lines))];
	const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');

	async function act(body: Record<string, unknown>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		const r = await fetch('/api/program', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, ...body }) }).catch(() => undefined);
		busy = false;
		const j = await r?.json().catch(() => null);
		if (!r?.ok) {
			error = !r ? 'Не сохранилось: нет связи с сервером' : (j?.message ?? 'Не сохранилось');
			return false;
		}
		error = null;
		onday(j);
		return true;
	}

	async function swap(m: PlanMealView) {
		swapping = m;
		options = null;
		const r = await fetch(`/api/program?today=${today}&swaps=${m.slot}`).catch(() => undefined);
		options = r?.ok ? await r.json() : [];
	}
	async function choose(o: SwapOption) {
		if (swapping && (await act({ action: 'eat', slot: swapping.slot, code: o.dish.code }))) swapping = null;
	}
	/** «Съел другое»: the meal leaves the plan, «Питание» opens on it */
	async function other(slot: Meal) {
		if (await act({ action: 'other', slot })) goto(`/food?add=${slot}`);
	}
</script>

<section class="card" aria-labelledby="h-plan">
	<div class="head">
		<h2 id="h-plan">План на сегодня</h2>
		<span class="muted small">{DAY_TYPE_LABEL[plan.type]} · ≈ {fmt(plan.planKcal)} ккал</span>
	</div>
	{#if error}<p class="err small" role="alert">{error}</p>{/if}
	<ul class="meals">
		{#each plan.meals as m (m.slot)}
			{@const done = m.status !== 'planned'}
			<li class:done>
				<div class="row">
					<div class="what">
						<span class="slot">{SLOT_LABEL[m.slot]}</span>
						{#if m.status === 'swapped'}
							<span class="name">Другое</span>
							<span class="meta muted"><span>записано в «<a href="/food">Питании</a>»</span></span>
						{:else if m.dish}
							<button class="name dish" aria-expanded={open === m.slot} onclick={() => (open = open === m.slot ? null : m.slot)}
								>{m.dish.name}<ChevronDown size={16} class={open === m.slot ? 'flip' : ''} /></button
							>
							<span class="meta muted"
								>{#if m.status === 'eaten'}<CircleCheck size={14} />{m.fromCode ? 'съедено, замена' : 'съедено'} · {/if}<span class="num"
									>{fmt(m.dish.n.kcal ?? 0)} ккал · {fmt(m.dish.n.p ?? 0)} г белка</span
								>
								<RedLines lines={linesOf(m.dish)} compact /></span
							>
						{:else}
							<span class="name">Свободный приём</span>
							<span class="meta muted">что угодно, <span class="num">до {fmt(plan.freeKcal)} ккал</span></span>
						{/if}
					</div>
					<div class="acts">
						{#if done}
							<button class="icon" disabled={busy} onclick={() => act({ action: 'undo', slot: m.slot })} aria-label="Вернуть план: {SLOT_LABEL[m.slot]}" title="Вернуть план"
								><Undo2 size={22} /></button
							>
						{:else}
							<button class="icon" disabled={busy} onclick={() => swap(m)} aria-label="Заменить: {SLOT_LABEL[m.slot]}" title="Заменить"><ArrowLeftRight size={22} /></button>
							{#if m.dish}
								<button class="icon eat" disabled={busy} onclick={() => act({ action: 'eat', slot: m.slot })} aria-label="Съел по плану: {SLOT_LABEL[m.slot]}" title="Съел по плану"
									><CircleCheck size={26} /></button
								>
							{:else}
								<button class="icon eat" disabled={busy} onclick={() => other(m.slot)} aria-label="Записать в «Питании»: {SLOT_LABEL[m.slot]}" title="Записать в «Питании»"
									><Plus size={24} /></button
								>
							{/if}
						{/if}
					</div>
				</div>
				{#if m.dish && open === m.slot && m.status !== 'swapped'}
					<div class="items" transition:slide={{ duration: 150 }}>
						<ul>
							{#each m.dish.items as i (i.ref)}
								<li><span>{i.name}<RedLines lines={i.lines} compact /></span><span class="num muted">{fmt(i.grams)} г</span></li>
							{/each}
						</ul>
						{#if m.dish.note}<p class="muted small">{m.dish.note}</p>{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
	<p class="muted small">Записанное по плану можно поправить в «<a href="/food">Питании</a>», как любую запись.</p>
</section>

{#if swapping}
	<Sheet title="Заменить: {SLOT_LABEL[swapping.slot].toLowerCase()}" onclose={() => (swapping = null)}>
		{#if options === null}
			<p class="muted center">Подбираю…</p>
		{:else}
			{#if options.length}
				<p class="muted small">Тот же приём, примерно столько же калорий. Тап — съел это, запишется в «Питание».</p>
				<ul class="opts">
					{#each options as o (o.dish.code)}
						<li>
							<button class="opt" disabled={busy} onclick={() => choose(o)}>
								<span class="oname">{o.dish.name}<RedLines lines={linesOf(o.dish)} compact /></span>
								<span class="muted small num">{fmt(o.dish.n.kcal ?? 0)} ккал ({signed(o.diff)}) · {fmt(o.dish.n.p ?? 0)} г белка</span>
								<span class="muted small">{o.dish.items.map((i) => i.name).join(', ')}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<button class="other" disabled={busy} onclick={() => swapping && other(swapping.slot)}><Plus size={20} />Съел другое — записать в «Питании»</button>
		{/if}
	</Sheet>
{/if}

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
	.row {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 0;
	}
	.what {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.slot {
		font-size: 12px;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.name {
		font-weight: 600;
		font-size: 16px;
		text-align: left;
	}
	.dish {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		width: fit-content;
		max-width: 100%;
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.dish :global(svg) {
		flex: none;
		color: var(--muted);
		transition: transform 0.15s;
	}
	.dish :global(svg.flip) {
		transform: rotate(180deg);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		font-size: 13px;
	}
	.done .name,
	.done .dish {
		color: var(--muted);
	}
	.acts {
		display: flex;
		flex: none;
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
		color: var(--muted);
		cursor: pointer;
	}
	.icon.eat {
		color: var(--text);
	}
	.icon:disabled {
		opacity: 0.4;
	}
	.items ul {
		list-style: none;
		margin: 0;
		padding: 0 0 8px;
		font-size: 14px;
	}
	.items li {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 3px 0;
	}
	.items li > span:first-child {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.items p {
		margin: 0 0 8px;
	}
	.opts {
		list-style: none;
		margin: 8px 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	.opt {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.oname {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
	}
	.other {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		width: 100%;
		min-height: 48px;
		margin: 4px 0 0;
		border: 1px dashed var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
</style>
