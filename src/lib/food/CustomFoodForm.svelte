<script lang="ts">
	import { onMount } from 'svelte';
	import Archive from '@lucide/svelte/icons/archive';
	import Camera from '@lucide/svelte/icons/camera';
	import { fmt, saltG, type FoodView } from '#lib/food.js';
	import { parseLabel, type LabelKey, type LabelResult } from '#lib/label.js';
	import { readLabel } from './ocr.js';

	/**
	 * A food from its label, per 100 g (or 100 ml): the name and the calories are enough; protein, fat, carbs and the
	 * salt are the usual next line of a label; the rest is folded. Israeli labels give sodium (נתרן, mg), European
	 * ones salt (g) — either is taken and kept as sodium. «Сфотографировать этикетку» reads the table from a photo
	 * (owner 9.12.2026, mostly Hebrew) and fills the fields; what it filled is marked, what it guessed is to check.
	 */
	interface Props {
		food: FoodView | null;
		/** a photo taken before the form opened (the picker's camera button) */
		photo?: File | null;
		/** a name to start with (the words searched for and not found) */
		name?: string;
		onsubmit: (x: Record<string, unknown>) => Promise<string | null>;
		onarchive?: () => Promise<string | null>;
	}
	let { food, photo = null, name: name0 = '', onsubmit, onarchive }: Props = $props();

	const s = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '' : fmt(Math.round(v * 10 ** d) / 10 ** d, d).replace(/\s/g, ''));
	// svelte-ignore state_referenced_locally
	const f0 = food;
	// svelte-ignore state_referenced_locally
	let name = $state(f0?.name ?? name0);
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
	/** read from a label, kept without a field of their own: cholesterol, calcium, iron, magnesium */
	let extra = $state<Record<string, number>>({});
	let busy = $state(false);
	let error = $state<string | null>(null);
	let more = $state(false);

	// ── the photo ──
	let input = $state<HTMLInputElement>();
	let shot = $state<string | null>(null);
	let big = $state(false);
	let progress = $state<number | null>(null);
	let read = $state<LabelResult | null>(null);
	let column = $state<'100' | 'other'>('100');
	let nameInput = $state<HTMLInputElement>();

	onMount(() => {
		if (photo) scan(photo);
		return () => shot && URL.revokeObjectURL(shot);
	});

	async function scan(file: File) {
		if (shot) URL.revokeObjectURL(shot);
		shot = URL.createObjectURL(file);
		read = null;
		error = null;
		progress = 0;
		try {
			const text = await readLabel(file, (x) => (progress = x));
			read = parseLabel(text);
			column = '100';
			fill(read.values);
			if (read.servingG && !portionG) ((portionLabel = 'порция'), (portionG = s(read.servingG, 0)));
			if (read.unit === 'ml') unit = 'ml';
			if (['fib', 'sug', 'sat', 'k'].some((x) => read!.values[x as LabelKey] !== undefined) || read.servingG) more = true;
			if (!name.trim()) setTimeout(() => nameInput?.focus(), 50);
		} catch (e) {
			// the real reason, short: it tells what to fix (a photo format, the network, the browser's memory)
			const why = e instanceof Error ? e.message : String(e);
			error = `Фото не прочиталось (${why.slice(0, 120) || 'неизвестная ошибка'}). Можно ввести числа вручную или найти продукт поиском.`;
		}
		progress = null;
	}
	function fill(v: LabelResult['values']) {
		const put = (key: LabelKey, d = 1) => (v[key] === undefined ? '' : s(v[key], d));
		kcal = put('kcal', 0);
		p = put('p');
		fat = put('f');
		c = put('c');
		fib = put('fib');
		sug = put('sug');
		sat = put('sat');
		k = put('k', 0);
		if (v.na !== undefined) ((saltMode = 'na'), (na = put('na', 0)));
		else if (v.salt !== undefined) ((saltMode = 'salt'), (salt = put('salt', 2)));
		else na = salt = '';
		extra = Object.fromEntries((['chol', 'ca', 'fe', 'mg'] as const).filter((x) => v[x] !== undefined).map((x) => [x, v[x]!]));
	}
	function useColumn(x: '100' | 'other') {
		if (!read?.other || x === column) return;
		column = x;
		fill(x === '100' ? read.values : read.other);
	}
	/** a field the photo filled: marked; one it corrected: to check */
	const mark = (key: LabelKey) => (!read ? '' : column === '100' && read.fixed.includes(key) ? 'check' : read.values[key] !== undefined ? 'scanned' : '');
	const LABELS: Partial<Record<LabelKey, string>> = { kcal: 'калории посчитаны из БЖУ', p: 'белки', c: 'углеводы', f: 'жиры', fib: 'клетчатка', sug: 'сахара', sat: 'насыщенные жиры' };

	const num = (x: string) => (x.trim() ? Number(x.replace(',', '.')) : null);
	const valid = $derived(name.trim().length > 0 && ((num(kcal) ?? 0) > 0 || num(p) !== null || num(fat) !== null || num(c) !== null));
	const u = $derived(unit === 'ml' ? 'мл' : 'г');

	async function go() {
		if (!valid || busy) return;
		busy = true;
		error = await onsubmit({
			...extra,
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
	<input class="file" type="file" accept="image/*" capture="environment" bind:this={input} onchange={(e) => {
			const f = e.currentTarget.files?.[0];
			e.currentTarget.value = '';
			if (f) scan(f);
		}} />
	{#if shot}
		<div class="scan">
			<button class="thumb" class:big onclick={() => (big = !big)} aria-label={big ? 'Уменьшить фото' : 'Увеличить фото'}><img src={shot} alt="Фото этикетки" /></button>
			<div class="sres" aria-live="polite">
				{#if progress !== null}
					<span>Читаю этикетку… {Math.round(progress * 100)}%</span>
					<span class="track"><span class="fill" style="width: {Math.round(progress * 100)}%"></span></span>
					<small class="muted">Первый раз дольше: загружается иврит (~4 МБ).</small>
				{:else if read && read.found >= 3}
					<span><b>Прочитано {read.found}</b> — сверьте с фото.</span>
					{#if read.fixed.length && column === '100'}<span class="warn">Исправлено по сверке чисел: {read.fixed.map((x) => LABELS[x] ?? x).join(', ')} — проверьте.</span>{/if}
					{#if read.suspicious}<span class="warn">Калории не сходятся с БЖУ — проверьте числа.</span>{/if}
					{#if read.other}
						<div class="seg" role="radiogroup" aria-label="Колонка таблицы">
							<button role="radio" aria-checked={column === '100'} class:on={column === '100'} onclick={() => useColumn('100')}>На 100 {u}</button>
							<button role="radio" aria-checked={column === 'other'} class:on={column === 'other'} onclick={() => useColumn('other')}>Другая колонка</button>
						</div>
					{/if}
				{:else if read}
					<span class="warn">Таблицу прочитать не удалось: снимите ближе и ровнее, при хорошем свете — или введите числа.</span>
				{/if}
				{#if progress === null}<button class="link" onclick={() => input?.click()}>Переснять</button>{/if}
			</div>
		</div>
	{:else}
		<button class="camera" onclick={() => input?.click()}><Camera size={20} />Сфотографировать этикетку<small>таблица «סימון תזונתי» — иврит или английский</small></button>
	{/if}

	<label class="wide">
		<span>Название</span>
		<input bind:value={name} bind:this={nameInput} maxlength="80" dir="auto" placeholder="По-русски или на иврите" />
	</label>

	<div class="per">
		<span>На 100</span>
		<div class="seg" role="radiogroup" aria-label="Единица">
			<button role="radio" aria-checked={unit === 'g'} class:on={unit === 'g'} onclick={() => (unit = 'g')}>г</button>
			<button role="radio" aria-checked={unit === 'ml'} class:on={unit === 'ml'} onclick={() => (unit = 'ml')}>мл</button>
		</div>
	</div>

	<div class="grid">
		<label class={mark('kcal')}><span>Калории</span><input inputmode="decimal" bind:value={kcal} placeholder="ккал" /></label>
		<label class={mark('p')}><span>Белки, г</span><input inputmode="decimal" bind:value={p} /></label>
		<label class={mark('f')}><span>Жиры, г</span><input inputmode="decimal" bind:value={fat} /></label>
		<label class={mark('c')}><span>Углеводы, г</span><input inputmode="decimal" bind:value={c} /></label>
	</div>

	<div class="saltrow">
		<div class="seg" role="radiogroup" aria-label="Соль или натрий">
			<button role="radio" aria-checked={saltMode === 'na'} class:on={saltMode === 'na'} onclick={() => (saltMode = 'na')}>Натрий, мг</button>
			<button role="radio" aria-checked={saltMode === 'salt'} class:on={saltMode === 'salt'} onclick={() => (saltMode = 'salt')}>Соль, г</button>
		</div>
		{#if saltMode === 'na'}
			<label class={mark('na')}><input inputmode="numeric" bind:value={na} aria-label="Натрий, мг на 100 {u}" placeholder="мг" /></label>
		{:else}
			<label class={mark('salt')}><input inputmode="decimal" bind:value={salt} aria-label="Соль, г на 100 {u}" placeholder="г" /></label>
		{/if}
	</div>

	<details bind:open={more}>
		<summary>Ещё с этикетки: клетчатка, сахар, порция…</summary>
		<div class="grid">
			<label class={mark('fib')}><span>Клетчатка, г</span><input inputmode="decimal" bind:value={fib} /></label>
			<label class={mark('sug')}><span>Сахара, г</span><input inputmode="decimal" bind:value={sug} /></label>
			<label class={mark('sat')}><span>Насыщ. жиры, г</span><input inputmode="decimal" bind:value={sat} /></label>
			<label class={mark('k')}><span>Калий, мг</span><input inputmode="numeric" bind:value={k} /></label>
			<label><span>Порция</span><input bind:value={portionLabel} maxlength="30" placeholder="упаковка" /></label>
			<label><span>Порция, {u}</span><input inputmode="decimal" bind:value={portionG} /></label>
			<label class="wide"><span>Производитель</span><input bind:value={brand} maxlength="60" dir="auto" /></label>
		</div>
	</details>

	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<div class="acts">
		{#if onarchive}
			<button class="icon" onclick={archive} aria-label="Убрать продукт из списка" title="Убрать из списка (записи останутся)" disabled={busy}><Archive size={20} /></button>
		{/if}
		<button class="primary" onclick={go} disabled={!valid || busy || progress !== null}>{food ? 'Сохранить' : 'Сохранить и выбрать количество'}</button>
	</div>
	<p class="muted">Без калорий они посчитаются из белков, жиров и углеводов (4 · 9 · 4 ккал на грамм). Продукт попадёт в «Мои» и в поиск.</p>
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
	.file {
		display: none;
	}
	.camera {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: 2px 10px;
		min-height: 56px;
		padding: 8px 14px;
		border: 1px dashed var(--text);
		border-radius: 12px;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}
	.camera :global(svg) {
		grid-row: span 2;
	}
	.camera small {
		font-weight: 400;
		font-size: 12px;
		color: var(--muted);
	}
	.scan {
		display: grid;
		grid-template-columns: 96px 1fr;
		gap: 10px;
		align-items: start;
	}
	.thumb {
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 10px;
		overflow: hidden;
		background: none;
		cursor: zoom-in;
	}
	.thumb img {
		display: block;
		width: 100%;
		max-height: 128px;
		object-fit: cover;
	}
	.thumb.big {
		grid-column: 1 / -1;
		cursor: zoom-out;
	}
	.thumb.big img {
		max-height: none;
		object-fit: contain;
	}
	.sres {
		display: grid;
		gap: 6px;
		font-size: 14px;
	}
	.sres .seg {
		margin-top: 2px;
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
		background: var(--ink-teal);
		transition: width 0.2s;
	}
	.warn {
		font-weight: 600;
	}
	.link {
		justify-self: start;
		min-height: 32px;
		padding: 0;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	/* filled from the photo: a quiet mark; corrected by the calories: to check */
	label.scanned input {
		border-color: var(--ink-teal);
	}
	label.check input {
		border: 2px solid var(--ink-amber);
	}
</style>
