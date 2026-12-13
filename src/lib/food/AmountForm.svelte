<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import MealPicker from './MealPicker.svelte';
	import FoodTags from './FoodTags.svelte';
	import RedLines from './RedLines.svelte';
	import type { FoodTag } from '#lib/redlines.js';
	import { fmt, saltG, scale, type Meal, type Nutrients, type Portion, type Tag } from '#lib/food.js';

	/**
	 * How much of a food: a number and its unit (grams or one of the food's portions), the meal, and what it comes
	 * to — calories, protein / fat / carbs, salt — while the number is typed. The same form adds a food and changes
	 * an entry (then with a delete icon).
	 */
	interface Props {
		name: string;
		sub?: string | null;
		unit?: 'g' | 'ml';
		per100: Nutrients;
		portions: Portion[];
		amount?: number;
		portion?: string;
		meal: Meal;
		submit: string;
		onsubmit: (x: { amount: number; portion: string; meal: Meal }) => Promise<string | null>;
		ondelete?: () => Promise<string | null>;
		/** the food's marks: rich in, too much of */
		tags?: Tag[];
		/** the red lines (Spec 014): ⛔ with the reason; with `ref` the owner can change the food's tags */
		lines?: FoodTag[];
		ref?: string | null;
		onlines?: (lines: FoodTag[]) => void;
	}
	let { name, sub = null, unit = 'g', per100, portions, amount: a0, portion: p0, meal: m0, submit, onsubmit, ondelete, tags = [], lines = [], ref = null, onlines }: Props = $props();

	// a portion is the usual start: «1 шт» is one tap; grams when the food has no portions
	// svelte-ignore state_referenced_locally
	let portion = $state(p0 ?? portions[0]?.label ?? '');
	// svelte-ignore state_referenced_locally
	let text = $state(String(a0 ?? (portion ? 1 : 100)).replace('.', ','));
	// svelte-ignore state_referenced_locally
	let meal = $state<Meal>(m0);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const u = $derived(unit === 'ml' ? 'мл' : 'г');
	const amount = $derived(Number(text.replace(',', '.')));
	const valid = $derived(Number.isFinite(amount) && amount > 0 && amount <= 5000);
	const per = $derived(portion ? (portions.find((p) => p.label === portion)?.grams ?? 0) : 1);
	const grams = $derived(valid ? Math.round(amount * per * 10) / 10 : 0);
	const n = $derived(scale(per100, grams));

	function pick(p: string) {
		if (p === portion) return;
		// switching between grams and a portion keeps the same food on the plate: 2 шт → 100 г → 2 шт
		const g = grams;
		portion = p;
		const next = p ? g / (portions.find((x) => x.label === p)?.grams ?? 1) : g;
		text = valid ? String(Math.round(next * (p ? 4 : 1)) / (p ? 4 : 1)).replace('.', ',') : text;
	}
	function step(d: number) {
		const s = portion ? 0.5 : 10;
		const next = Math.max(s, Math.round(((valid ? amount : 0) + d * s) * 100) / 100);
		text = String(next).replace('.', ',');
	}

	async function go() {
		if (!valid || busy) return;
		busy = true;
		error = await onsubmit({ amount: Math.round(amount * 100) / 100, portion, meal });
		busy = false;
	}
	async function del() {
		if (!ondelete || busy) return;
		busy = true;
		error = await ondelete();
		busy = false;
	}
</script>

<div class="af">
	<div class="head">
		<div class="names">
			<b dir="auto">{name}</b>
			{#if sub}<small dir="auto">{sub}</small>{/if}
		</div>
		{#if ondelete}
			<button class="icon" onclick={del} aria-label="Удалить запись" title="Удалить" disabled={busy}><Trash2 size={20} /></button>
		{/if}
	</div>

	<div class="amount">
		<button class="pm" onclick={() => step(-1)} aria-label="Меньше">−</button>
		<!-- svelte-ignore a11y_autofocus -->
		<input class="num" inputmode="decimal" bind:value={text} aria-label="Количество" aria-invalid={!valid} autofocus onkeydown={(e) => e.key === 'Enter' && go()} />
		<button class="pm" onclick={() => step(1)} aria-label="Больше">+</button>
	</div>

	<div class="units" role="radiogroup" aria-label="Единица">
		{#each portions as p (p.label)}
			<button role="radio" aria-checked={portion === p.label} class:on={portion === p.label} onclick={() => pick(p.label)}><bdi>{p.label}</bdi> <small>{fmt(p.grams)} {u}</small></button>
		{/each}
		<button role="radio" aria-checked={portion === ''} class:on={portion === ''} onclick={() => pick('')}>{u}</button>
	</div>

	<div class="preview" aria-live="polite">
		<span class="kc"><b class="num">{fmt(n.kcal)}</b> ккал{#if portion}<small class="num">{fmt(grams)} {u}</small>{/if}</span>
		<span class="mac num">Б {fmt(n.p)} · Ж {fmt(n.f)} · У {fmt(n.c)}</span>
		<span class="salt num">Соль {n.na === null ? '—' : fmt(saltG(n.na), (saltG(n.na) ?? 0) < 1 ? 2 : 1)} г</span>
	</div>
	{#if tags.length}
		<div class="marks"><FoodTags {tags} {per100} {unit} /><small class="muted">на 100 {u}</small></div>
	{/if}
	{#if lines.length || (ref && ref !== 'quick')}
		<RedLines {lines} ref={ref && ref !== 'quick' ? ref : null} onchange={onlines} />
	{/if}

	<MealPicker bind:value={meal} />

	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<button class="primary" onclick={go} disabled={!valid || busy}>{submit}</button>
</div>

<style>
	.marks {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	.marks .muted {
		color: var(--muted);
		font-size: 12px;
	}
	.af {
		display: grid;
		gap: 12px;
		padding: 4px 0 8px;
	}
	.head {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
	.names {
		flex: 1;
		display: grid;
		gap: 2px;
	}
	.names b {
		font-size: 17px;
	}
	.names small {
		font-size: 12px;
		color: var(--muted);
	}
	.icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: -6px -8px 0 0;
		border: none;
		border-radius: 12px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.amount {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
	}
	.amount input {
		width: 6em;
		min-height: 48px;
		padding: 0 8px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 24px;
		font-weight: 700;
		text-align: center;
	}
	.amount input[aria-invalid='true'] {
		border-color: var(--text);
	}
	.pm {
		width: 48px;
		height: 48px;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: none;
		color: var(--text);
		font-size: 22px;
		cursor: pointer;
	}
	.units {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.units button {
		flex: none;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.units small {
		font-size: 11px;
	}
	.units button.on {
		border-color: var(--text);
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.preview {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: baseline;
		gap: 2px 12px;
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--bg);
		font-size: 14px;
	}
	.kc {
		grid-row: span 2;
	}
	.kc b {
		font-size: 26px;
	}
	.kc small {
		display: block;
		font-size: 12px;
		color: var(--muted);
	}
	.mac,
	.salt {
		justify-self: end;
		color: var(--muted);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.err {
		margin: 0;
		font-weight: 600;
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
	.primary:disabled {
		opacity: 0.4;
	}
</style>
