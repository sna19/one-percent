<script lang="ts">
	import { onMount } from 'svelte';
	import Utensils from '@lucide/svelte/icons/utensils';
	import Scale from '@lucide/svelte/icons/scale';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import { fmt } from '#lib/food.js';
	import type { PlanSummary } from '#lib/plan.js';

	/**
	 * Spec 015, step 6 — «Итоги недели» of the program: the plan kept, the weight against its milestones, the salt
	 * against the pressure (for information). Plain words, no colour of failure; an outing or a night shift is not a lapse.
	 * When the plan was kept and the weight stands — the offer to lower the norm, the owner decides.
	 */
	interface Props {
		summary: PlanSummary;
		/** the current week: «пока», and the offer */
		current: boolean;
		busy?: boolean;
		oncut?: () => void;
	}
	let { summary: s, current, busy = false, oncut }: Props = $props();

	const LATER = 'program.cut.later';
	let later = $state<string | null>(null);
	onMount(() => (later = localStorage.getItem(LATER)));
	function notNow() {
		localStorage.setItem(LATER, s.start);
		later = s.start;
	}

	const WEEKS: Record<number, string> = { 1: 'Неделю', 2: 'Две недели', 3: 'Три недели', 4: 'Четыре недели', 5: 'Пять недель', 6: 'Шесть недель' };
	const kg = (x: number) => x.toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
	const signed = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '±') + kg(Math.abs(x));
	const bp = (x: { sys: number; dia: number }) => `${x.sys}/${x.dia}`;
	const p = $derived(s.plan);
	const w = $derived(s.weight);
	const delta = $derived(w.from !== null && w.to !== null ? Math.round((w.to - w.from) * 10) / 10 : null);
	const free = $derived([p.outings ? `выход ${p.outings}` : '', p.nights ? `ночная смена ${p.nights}` : ''].filter(Boolean).join(', '));
</script>

<section class="card" aria-label="Итоги недели">
	<h2>{current ? 'Неделя пока' : 'Итоги недели'}</h2>
	{#if s.days === 0}
		<p class="muted">Неделя только началась — итоги появятся завтра.</p>
	{:else}
		<div class="row">
			<Utensils size={18} />
			<div>
				<b>План</b>
				{#if p.share === null}
					<span class="muted">— приёмы не отмечены</span>
				{:else}
					<span class="num">{p.share}% по плану</span>
					<p class="muted small num">
						{p.byPlan} из {p.byPlan + p.other + p.unmarked} приёмов{#if p.other}{`; другое — ${p.other}`}{/if}{#if p.unmarked}{`; не отмечено — ${p.unmarked}`}{/if}{#if free}{`. ${free[0].toUpperCase()}${free.slice(1)} — не в счёт`}{/if}
					</p>
				{/if}
			</div>
		</div>
		<div class="row">
			<Scale size={18} />
			<div>
				<b>Вес</b>
				{#if w.to === null}
					<span class="muted">— взвешиваний нет</span>
				{:else}
					<span class="num">{#if w.from !== null && delta !== null}{kg(w.from)} → {kg(w.to)} кг ({signed(delta)}){:else}{kg(w.to)} кг{/if}</span>
					<p class="muted small num">
						{#if w.passed.length}{`Пройдена веха ${w.passed.map(kg).join(', ')} кг. `}{/if}{#if w.next !== null && w.left !== null}{`До вехи ${kg(w.next)} кг — ${kg(w.left)} кг.`}{:else if !w.passed.length}Вехи — в «Профиле здоровья».{/if}
					</p>
				{/if}
			</div>
		</div>
		<div class="row">
			<HeartPulse size={18} />
			<div>
				<b>Соль и давление</b>
				{#if !s.salt.logged}
					<span class="muted">— еда не записывалась</span>
				{:else}
					<span class="num">солёных дней {s.salt.salty} из {s.salt.logged}</span>
					<p class="muted small num">
						Солёный — натрий выше {fmt(s.salt.limit)} мг.
						{#if s.salt.after && s.salt.other}
							{`Давление после солёных — ${bp(s.salt.after)}, после остальных — ${bp(s.salt.other)}. Для сведения, не вывод.`}
						{:else if s.salt.salty && s.salt.salty < s.salt.logged}
							{`Сравнить с давлением — когда с каждой стороны будет от ${s.salt.min} замеров (сейчас ${s.salt.sittings.after} и ${s.salt.sittings.other}).`}
						{/if}
					</p>
				{/if}
			</div>
		</div>
	{/if}
	{#if current && s.cut && later !== s.start}
		{@const c = s.cut}
		<div class="offer" role="group" aria-label="Снизить норму">
			<p>
				{WEEKS[c.weeks] ?? `${c.weeks} нед.`} подряд план соблюдён {c.share === 100 ? 'полностью' : `не ниже ${c.share}%`}, а вес не падает ({kg(c.kgFrom)} → {kg(c.kgTo)} кг). Снизить норму на {fmt(c.from - c.to)} ккал: {fmt(c.from)} → {fmt(c.to)}?
			</p>
			<p class="muted small">Решаете вы. Норма — в «<a href="/food/body">Вес и цели</a>».</p>
			<div class="acts">
				<button class="primary" disabled={busy} onclick={() => oncut?.()}>Снизить</button>
				<button class="plain" onclick={notNow}>Не сейчас</button>
			</div>
		</div>
	{/if}
</section>

<style>
	.card {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 0 0 6px;
		font-size: 16px;
	}
	.row {
		display: grid;
		grid-template-columns: 18px 1fr;
		gap: 10px;
		padding: 6px 0;
		font-size: 15px;
	}
	.row + .row {
		border-top: 1px solid var(--line);
	}
	.row :global(svg) {
		margin-top: 2px;
		color: var(--muted);
	}
	.row p {
		margin: 2px 0 0;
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
	p {
		margin: 0;
	}
	a {
		color: var(--link);
	}
	.offer {
		margin: 8px 0 0;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		display: grid;
		gap: 6px;
		font-size: 15px;
	}
	.acts {
		display: flex;
		gap: 8px;
	}
	.acts button {
		min-height: 44px;
		padding: 0 16px;
		border-radius: 10px;
		font: inherit;
		cursor: pointer;
	}
	.primary {
		border: none;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.primary:disabled {
		opacity: 0.5;
	}
	.plain {
		border: 1px solid var(--line);
		background: none;
		color: var(--text);
	}
</style>
