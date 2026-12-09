<script lang="ts">
	import Archive from '@lucide/svelte/icons/archive';
	import { fmt, saltG, type FoodView } from '#lib/food.js';

	/**
	 * A food from its label, per 100 g (or 100 ml): the name and the calories are enough; protein, fat, carbs and the
	 * salt are the usual next line of a label; the rest is folded. Israeli labels give sodium (נתרן, mg), European
	 * ones salt (g) — either is taken and kept as sodium.
	 */
	interface Props {
		food: FoodView | null;
		onsubmit: (x: Record<string, unknown>) => Promise<string | null>;
		onarchive?: () => Promise<string | null>;
	}
	let { food, onsubmit, onarchive }: Props = $props();

	const s = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '' : fmt(Math.round(v * 10 ** d) / 10 ** d, d).replace(/\s/g, ''));
	// svelte-ignore state_referenced_locally
	const f0 = food;
	let name = $state(f0?.name ?? '');
	let brand = $state(f0?.sub ?? '');
	let unit = $state<'g' | 'ml'>(f0?.unit ?? 'g');
	let kcal = $state(s(f0?.per100.kcal, 0));
	let p = $state(s(f0?.per100.p));
	let fat = $state(s(f0?.per100.f));
	let c = $state(s(f0?.per100.c));
	let saltMode = $state<'salt' | 'na'>('na');
	let na = $state(s(f0?.per100.na, 0));
	let salt = $state(s(saltG(f0?.per100.na ?? null), 2));
	let fib = $state(s(f0?.per100.fib));
	let sug = $state(s(f0?.per100.sug));
	let sat = $state(s(f0?.per100.sat));
	let k = $state(s(f0?.per100.k, 0));
	let portionLabel = $state(f0?.portions[0]?.label ?? '');
	let portionG = $state(s(f0?.portions[0]?.grams, 0));
	let busy = $state(false);
	let error = $state<string | null>(null);

	const num = (x: string) => (x.trim() ? Number(x.replace(',', '.')) : null);
	const valid = $derived(name.trim().length > 0 && ((num(kcal) ?? 0) > 0 || num(p) !== null || num(fat) !== null || num(c) !== null));
	const u = $derived(unit === 'ml' ? 'мл' : 'г');

	async function go() {
		if (!valid || busy) return;
		busy = true;
		error = await onsubmit({
			name: name.trim(),
			brand: brand.trim(),
			unit,
			kcal: num(kcal),
			p: num(p),
			f: num(fat),
			c: num(c),
			na: saltMode === 'na' ? num(na) : null,
			salt: saltMode === 'salt' ? num(salt) : null,
			fib: num(fib),
			sug: num(sug),
			sat: num(sat),
			k: num(k),
			portions: portionLabel.trim() && num(portionG) ? [{ label: portionLabel.trim(), grams: num(portionG) }] : []
		});
		busy = false;
	}
	async function archive() {
		if (!onarchive || busy) return;
		busy = true;
		error = await onarchive();
		busy = false;
	}
</script>

<div class="cf">
	<label class="wide">
		<span>Название</span>
		<input bind:value={name} maxlength="80" placeholder="Например: творог 5%, «Тнува»" />
	</label>

	<div class="per">
		<span>На 100</span>
		<div class="seg" role="radiogroup" aria-label="Единица">
			<button role="radio" aria-checked={unit === 'g'} class:on={unit === 'g'} onclick={() => (unit = 'g')}>г</button>
			<button role="radio" aria-checked={unit === 'ml'} class:on={unit === 'ml'} onclick={() => (unit = 'ml')}>мл</button>
		</div>
	</div>

	<div class="grid">
		<label><span>Калории</span><input inputmode="decimal" bind:value={kcal} placeholder="ккал" /></label>
		<label><span>Белки, г</span><input inputmode="decimal" bind:value={p} /></label>
		<label><span>Жиры, г</span><input inputmode="decimal" bind:value={fat} /></label>
		<label><span>Углеводы, г</span><input inputmode="decimal" bind:value={c} /></label>
	</div>

	<div class="saltrow">
		<div class="seg" role="radiogroup" aria-label="Соль или натрий">
			<button role="radio" aria-checked={saltMode === 'na'} class:on={saltMode === 'na'} onclick={() => (saltMode = 'na')}>Натрий, мг</button>
			<button role="radio" aria-checked={saltMode === 'salt'} class:on={saltMode === 'salt'} onclick={() => (saltMode = 'salt')}>Соль, г</button>
		</div>
		{#if saltMode === 'na'}
			<input inputmode="numeric" bind:value={na} aria-label="Натрий, мг на 100 {u}" placeholder="мг" />
		{:else}
			<input inputmode="decimal" bind:value={salt} aria-label="Соль, г на 100 {u}" placeholder="г" />
		{/if}
	</div>

	<details>
		<summary>Ещё с этикетки: клетчатка, сахар, порция…</summary>
		<div class="grid">
			<label><span>Клетчатка, г</span><input inputmode="decimal" bind:value={fib} /></label>
			<label><span>Сахара, г</span><input inputmode="decimal" bind:value={sug} /></label>
			<label><span>Насыщ. жиры, г</span><input inputmode="decimal" bind:value={sat} /></label>
			<label><span>Калий, мг</span><input inputmode="numeric" bind:value={k} /></label>
			<label><span>Порция</span><input bind:value={portionLabel} maxlength="30" placeholder="упаковка" /></label>
			<label><span>Порция, {u}</span><input inputmode="decimal" bind:value={portionG} /></label>
			<label class="wide"><span>Производитель</span><input bind:value={brand} maxlength="60" /></label>
		</div>
	</details>

	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<div class="acts">
		{#if onarchive}
			<button class="icon" onclick={archive} aria-label="Убрать продукт из списка" title="Убрать из списка (записи останутся)" disabled={busy}><Archive size={20} /></button>
		{/if}
		<button class="primary" onclick={go} disabled={!valid || busy}>{food ? 'Сохранить' : 'Создать и выбрать количество'}</button>
	</div>
	<p class="muted">Без калорий они посчитаются из белков, жиров и углеводов (4 · 9 · 4 ккал на грамм).</p>
</div>

<style>
	.cf {
		display: grid;
		gap: 12px;
		padding: 4px 0 8px;
	}
	label {
		display: grid;
		gap: 2px;
		font-size: 12px;
		color: var(--muted);
	}
	.wide {
		grid-column: 1 / -1;
	}
	input {
		width: 100%;
		box-sizing: border-box;
		min-height: 44px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
		font-variant-numeric: tabular-nums;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		margin-top: 6px;
	}
	.per {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
		color: var(--muted);
	}
	.saltrow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 7em;
		align-items: center;
		gap: 8px;
	}
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
		min-height: 36px;
		padding: 0 10px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--text);
		color: var(--bg);
		font-weight: 700;
	}
	summary {
		min-height: 36px;
		color: var(--muted);
		font-size: 14px;
		cursor: pointer;
	}
	.err {
		margin: 0;
		font-weight: 600;
	}
	.acts {
		display: flex;
		gap: 8px;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.primary {
		flex: 1;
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
	.muted {
		margin: 0;
		font-size: 12px;
		color: var(--muted);
	}
</style>
