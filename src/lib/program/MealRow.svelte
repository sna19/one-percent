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
	import DishOptions from './DishOptions.svelte';
	import { fmt } from '#lib/food.js';
	import type { ProgramDay } from '#lib/health.js';
	import { dishLines, OUTING_PLACES, SLOT_LABEL, timeText, type PlanDay, type PlanMealView, type SwapOption } from '#lib/plan.js';

	/**
	 * One meal of the program's day (Spec 015, steps 3–4) — on «Программа» and as «Следующий приём» on «Сегодня»:
	 * «Съел по плану» writes the dish to «Питание» in one tap; «Заменить» offers dishes of the same meal with about as
	 * many calories (a tap writes the chosen one) or «Съел другое» — «Питание» opens on the meal; «↶» — back to the
	 * plan. A tap on the dish's name shows its foods with grams.
	 */
	interface Props {
		meal: PlanMealView;
		plan: PlanDay;
		today: string;
		onday: (d: ProgramDay) => void;
		/** the time beside the meal's name (the card «Следующий приём» has it in its title) */
		time?: boolean;
	}
	let { meal: m, plan, today, onday, time = true }: Props = $props();

	let open = $state(false);
	let swapping = $state(false);
	let options = $state<SwapOption[] | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const done = $derived(m.status !== 'planned');
	const place = $derived(OUTING_PLACES.find((p) => p.key === plan.scenario?.place)?.label ?? null);
	const NOTE = { night: 'ночная смена', light: 'полегче — после выхода или смены' } as const;

	async function act(body: Record<string, unknown>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		const r = await fetch('/api/program', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, slot: m.slot, ...body }) }).catch(() => undefined);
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
	async function swap() {
		swapping = true;
		options = null;
		const r = await fetch(`/api/program?today=${today}&swaps=${m.slot}`).catch(() => undefined);
		options = r?.ok ? await r.json() : [];
	}
	async function choose(o: SwapOption) {
		if (await act({ action: 'eat', code: o.dish.code })) swapping = false;
	}
	/** «Съел другое»: the meal leaves the plan, «Питание» opens on it */
	async function other() {
		if (await act({ action: 'other' })) goto(`/food?add=${m.slot}`);
	}
</script>

<div class="row" class:done>
	<div class="what">
		<span class="slot">{SLOT_LABEL[m.slot]}{#if time}{' · '}<span class="num">{timeText(m.time)}</span>{/if}</span>
		{#if m.status === 'swapped'}
			<span class="name">Другое</span>
			<span class="meta muted"><span>записано в «<a href="/food">Питании</a>»</span></span>
		{:else if m.dish}
			<button class="name dish" aria-expanded={open} onclick={() => (open = !open)}>{m.dish.name}<ChevronDown size={16} class={open ? 'flip' : ''} /></button>
			<span class="meta muted"
				>{#if m.status === 'eaten'}<CircleCheck size={14} />{m.fromCode ? 'съедено, замена' : 'съедено'} · {:else if m.note === 'night' || m.note === 'light'}{NOTE[m.note]} · {/if}<span class="num"
					>{fmt(m.dish.n.kcal ?? 0)} ккал · {fmt(m.dish.n.p ?? 0)} г белка</span
				>
				<RedLines lines={dishLines(m.dish)} compact /></span
			>
		{:else if m.note === 'outing'}
			<span class="name">Выход{place ? `: ${place}` : ''}</span>
			<span class="meta muted">по подсказкам места, <span class="num">до {fmt(plan.freeKcal)} ккал</span></span>
		{:else}
			<span class="name">Свободный приём</span>
			<span class="meta muted">что угодно, <span class="num">до {fmt(plan.freeKcal)} ккал</span></span>
		{/if}
		{#if error}<span class="err small" role="alert">{error}</span>{/if}
	</div>
	<div class="acts">
		{#if done}
			<button class="icon" disabled={busy} onclick={() => act({ action: 'undo' })} aria-label="Вернуть план: {SLOT_LABEL[m.slot]}" title="Вернуть план"><Undo2 size={22} /></button>
		{:else}
			<button class="icon" disabled={busy} onclick={swap} aria-label="Заменить: {SLOT_LABEL[m.slot]}" title="Заменить"><ArrowLeftRight size={22} /></button>
			{#if m.dish}
				<button class="icon eat" disabled={busy} onclick={() => act({ action: 'eat' })} aria-label="Съел по плану: {SLOT_LABEL[m.slot]}" title="Съел по плану"><CircleCheck size={26} /></button>
			{:else}
				<button class="icon eat" disabled={busy} onclick={other} aria-label="Записать в «Питании»: {SLOT_LABEL[m.slot]}" title="Записать в «Питании»"><Plus size={24} /></button>
			{/if}
		{/if}
	</div>
</div>
{#if m.dish && open && m.status !== 'swapped'}
	<div class="items" transition:slide={{ duration: 150 }}>
		<ul>
			{#each m.dish.items as i (i.ref)}
				<li><span>{i.name}<RedLines lines={i.lines} compact /></span><span class="num muted">{fmt(i.grams)} г</span></li>
			{/each}
		</ul>
		{#if m.dish.note}<p class="muted small">{m.dish.note}</p>{/if}
	</div>
{/if}

{#if swapping}
	<Sheet title="Заменить: {SLOT_LABEL[m.slot].toLowerCase()}" onclose={() => (swapping = false)}>
		{#if options === null}
			<p class="muted center">Подбираю…</p>
		{:else}
			{#if options.length}
				<p class="muted small">Тот же приём, примерно столько же калорий. Тап — съел это, запишется в «Питание».</p>
				<DishOptions {options} {busy} onpick={choose} />
			{/if}
			<button class="other" disabled={busy} onclick={other}><Plus size={20} />Съел другое — записать в «Питании»</button>
		{/if}
	</Sheet>
{/if}

<style>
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
		font-size: 13px;
	}
	.meta :global(svg) {
		vertical-align: -2px;
		margin-right: 3px;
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
