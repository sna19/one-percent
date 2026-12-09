<script lang="ts" module>
	import type { FoodView } from '#lib/food.js';
	/** the everyday foods, fetched once per visit: they ship with the app and do not change */
	let everydayCache: FoodView[] | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import Flame from '@lucide/svelte/icons/flame';
	import PackagePlus from '@lucide/svelte/icons/package-plus';
	import Check from '@lucide/svelte/icons/check';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Sheet from '#lib/Sheet.svelte';
	import AmountForm from './AmountForm.svelte';
	import CustomFoodForm from './CustomFoodForm.svelte';
	import QuickForm from './QuickForm.svelte';
	import MealPicker from './MealPicker.svelte';
	import { amountText, fmt, MEALS, type Meal, type Recent } from '#lib/food.js';

	/**
	 * «Добавить еду»: what was eaten before comes first, with «+» that writes it again as last time — the most
	 * common entry is one tap; a word finds a food among the owner's own, the everyday ones and the whole USDA
	 * catalog; a tap on a food asks how much. «Калории» writes a number without a food (a restaurant, a guess),
	 * «Новый продукт» — from a label. The sheet stays open for the next food of the meal.
	 */
	interface Props {
		meal: Meal;
		recent: Recent[];
		custom: FoodView[];
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onclose: () => void;
	}
	let { meal: m0, recent, custom, post, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let meal = $state<Meal>(m0);
	let view = $state<'list' | 'amount' | 'quick' | 'custom'>('list');
	// svelte-ignore state_referenced_locally
	let list = $state<'recent' | 'mine' | 'all'>(recent.length ? 'recent' : 'all');
	let q = $state('');
	let found = $state<FoodView[] | null>(null);
	let searching = $state(false);
	let all = $state<FoodView[]>(everydayCache ?? []);
	let chosen = $state<{ food: FoodView; amount?: number; portion?: string } | null>(null);
	let added = $state<string | null>(null);
	let error = $state<string | null>(null);
	let editCustom = $state<FoodView | null>(null);

	onMount(() => {
		if (!everydayCache)
			fetch('/api/food/search')
				.then((r) => (r.ok ? r.json() : []))
				.then((x: FoodView[]) => (all = everydayCache = x))
				.catch(() => {});
	});

	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;
	$effect(() => {
		const words = q.trim();
		clearTimeout(timer);
		if (!words) return void (found = null);
		searching = true;
		timer = setTimeout(async () => {
			const n = ++asked;
			const r = await fetch(`/api/food/search?q=${encodeURIComponent(words)}`).catch(() => undefined);
			if (n !== asked) return;
			searching = false;
			found = r?.ok ? await r.json() : [];
		}, 180);
	});

	const groups = $derived.by(() => {
		const m = new Map<string, FoodView[]>();
		for (const f of all) m.set(f.group ?? '', [...(m.get(f.group ?? '') ?? []), f]);
		return [...m];
	});
	const mealLabel = $derived(MEALS.find((x) => x.key === meal)!.label);
	/** a food's line: its usual portion with calories, or per 100 g */
	const hint = (f: FoodView) => {
		const p = f.portions[0];
		const u = f.unit === 'ml' ? 'мл' : 'г';
		return p ? `${p.label} · ${fmt(((f.per100.kcal ?? 0) * p.grams) / 100)} ккал` : `100 ${u} · ${fmt(f.per100.kcal)} ккал`;
	};

	async function addRecent(r: Recent) {
		error = (await post({ action: 'add', meal, ref: r.ref, amount: r.amount, portion: r.portion })).error;
		if (!error) added = `${r.name} · ${fmt(r.kcal)} ккал`;
	}
	async function addFood(f: FoodView) {
		const p = f.portions[0];
		error = (await post({ action: 'add', meal, ref: f.ref, amount: p ? 1 : 100, portion: p?.label ?? '' })).error;
		if (!error) added = `${f.name} · ${fmt(((f.per100.kcal ?? 0) * (p?.grams ?? 100)) / 100)} ккал`;
	}
	async function open(ref: string, amount?: number, portion?: string, fresh = false) {
		const local = fresh ? undefined : [...custom, ...(found ?? []), ...all].find((f) => f.ref === ref);
		const food = local ?? (await fetch(`/api/food/item?ref=${encodeURIComponent(ref)}`).then((r) => (r.ok ? (r.json() as Promise<FoodView>) : null)).catch(() => null));
		if (!food) return void (error = 'Продукт не найден: его удалили?');
		chosen = { food, amount, portion };
		view = 'amount';
	}
	const back = () => ((view = 'list'), (chosen = null), (editCustom = null));
	const title = $derived(view === 'quick' ? 'Калории без продукта' : view === 'custom' ? (editCustom ? 'Свой продукт' : 'Новый продукт') : `Добавить · ${mealLabel}`);
</script>

{#snippet row(f: FoodView)}
	<li class="frow">
		<button class="pick" onclick={() => open(f.ref)}>
			<span class="fn">{f.name}</span>
			<small>{hint(f)}{f.sub && f.source !== 'everyday' ? ` · ${f.sub}` : ''}</small>
		</button>
		{#if f.source === 'custom'}
			<button class="mini" onclick={() => ((editCustom = f), (view = 'custom'))} aria-label="Изменить продукт: {f.name}" title="Изменить"><Pencil size={18} /></button>
		{/if}
		<button class="add" onclick={() => addFood(f)} aria-label="Добавить: {f.name}, {hint(f)}" title="Добавить"><Plus size={20} /></button>
	</li>
{/snippet}

<Sheet {title} {onclose} onback={view !== 'list' ? back : undefined} tall>
	{#if view === 'amount' && chosen}
		<AmountForm
			name={chosen.food.name}
			sub={chosen.food.sub}
			unit={chosen.food.unit}
			per100={chosen.food.per100}
			portions={chosen.food.portions}
			amount={chosen.amount}
			portion={chosen.portion}
			{meal}
			submit="Добавить"
			onsubmit={async (x) => {
				const e = (await post({ action: 'add', ref: chosen!.food.ref, ...x })).error;
				if (!e) {
					added = chosen!.food.name;
					meal = x.meal;
					back();
				}
				return e;
			}}
		/>
	{:else if view === 'quick'}
		<QuickForm
			{meal}
			onsubmit={async (x) => {
				const e = (await post({ action: 'quick', ...x })).error;
				if (!e) {
					added = `${x.name || 'Быстрая запись'} · ${fmt(x.kcal)} ккал`;
					meal = x.meal;
					back();
				}
				return e;
			}}
		/>
	{:else if view === 'custom'}
		<CustomFoodForm
			food={editCustom}
			onsubmit={async (x) => {
				const r = await post({ action: 'custom', ...x, id: editCustom ? Number(editCustom.ref.slice(7)) : undefined });
				if (!r.error && r.id) {
					back();
					list = 'mine';
					// the food is new or changed: read it again, then ask how much
					open(`custom:${r.id}`, undefined, undefined, true);
				}
				return r.error;
			}}
			onarchive={editCustom
				? async () => {
						const e = (await post({ action: 'archiveCustom', id: Number(editCustom!.ref.slice(7)) })).error;
						if (!e) back();
						return e;
					}
				: undefined}
		/>
	{:else}
		<div class="top">
			<label class="search">
				<Search size={18} />
				<input type="search" bind:value={q} placeholder="Продукт: гречка, яйцо, хумус…" aria-label="Найти продукт" enterkeyhint="search" />
			</label>
			<MealPicker bind:value={meal} />
			{#if added}<p class="added" role="status"><Check size={16} />Записано: {added}</p>{/if}
			{#if error}<p class="err" role="alert">{error}</p>{/if}
		</div>

		{#if found !== null}
			{#if found.length}
				<ul class="list">
					{#each found as f (f.ref)}{@render row(f)}{/each}
				</ul>
				<p class="muted small">Русские названия — частые продукты; остальное из базы USDA (по-английски: «chicken», «rice»).</p>
			{:else if !searching}
				<p class="muted center">Ничего не нашлось. Попробуйте другое слово, по-английски, или добавьте свой продукт.</p>
			{/if}
		{:else}
			<div class="seg" role="tablist" aria-label="Список">
				<button role="tab" aria-selected={list === 'recent'} class:on={list === 'recent'} onclick={() => (list = 'recent')}>Недавние</button>
				<button role="tab" aria-selected={list === 'mine'} class:on={list === 'mine'} onclick={() => (list = 'mine')}>Мои</button>
				<button role="tab" aria-selected={list === 'all'} class:on={list === 'all'} onclick={() => (list = 'all')}>Продукты</button>
			</div>
			{#if list === 'recent'}
				{#if recent.length}
					<ul class="list">
						{#each recent as r (r.ref + r.name)}
							<li class="frow">
								<button class="pick" onclick={() => open(r.ref, r.amount, r.portion)}>
									<span class="fn">{r.name}</span>
									<small>{amountText(r.amount, r.portion, r.grams)} · {fmt(r.kcal)} ккал</small>
								</button>
								<button class="add" onclick={() => addRecent(r)} aria-label="Добавить как в прошлый раз: {r.name}" title="Как в прошлый раз"><Plus size={20} /></button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="muted center">Здесь появится то, что вы едите, — чтобы записывать одним касанием.</p>
				{/if}
			{:else if list === 'mine'}
				{#if custom.length}
					<ul class="list">
						{#each custom as f (f.ref)}{@render row(f)}{/each}
					</ul>
				{:else}
					<p class="muted center">Свои продукты — с этикетки: калории, белки, жиры, углеводы и соль на 100 г.</p>
				{/if}
			{:else}
				{#each groups as [g, foods] (g)}
					<h3>{g}</h3>
					<ul class="list">
						{#each foods as f (f.ref)}{@render row(f)}{/each}
					</ul>
				{/each}
			{/if}
		{/if}

		<div class="more">
			<button onclick={() => (view = 'quick')}><Flame size={18} />Калории</button>
			<button onclick={() => ((editCustom = null), (view = 'custom'))}><PackagePlus size={18} />Новый продукт</button>
		</div>
	{/if}
</Sheet>

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 1;
		display: grid;
		gap: 8px;
		padding: 2px 0 8px;
		background: var(--surface);
	}
	.search {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 0 12px;
		border-radius: 12px;
		background: var(--bg);
		color: var(--muted);
	}
	.search input {
		flex: 1;
		min-width: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 16px;
		outline: none;
	}
	/* the lists: tabs with a line, unlike the meal's segments above them */
	.seg {
		display: flex;
		margin: 0 0 4px;
		border-bottom: 1px solid var(--line);
	}
	.seg button {
		flex: 1;
		min-width: 0;
		min-height: 38px;
		padding: 0 4px;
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
	.added {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: 14px;
	}
	.err {
		margin: 0;
		font-weight: 600;
	}
	h3 {
		margin: 14px 0 2px;
		font-size: 13px;
		color: var(--muted);
		font-weight: 600;
	}
	.list {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.frow {
		display: flex;
		align-items: center;
		gap: 4px;
		border-bottom: 1px solid var(--line);
	}
	.pick {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 1px;
		min-height: 52px;
		padding: 6px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.fn {
		font-size: 15px;
		overflow-wrap: anywhere;
	}
	.pick small {
		font-size: 12px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.add,
	.mini {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--link);
		cursor: pointer;
	}
	.mini {
		color: var(--muted);
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 12px;
	}
	.center {
		text-align: center;
		margin: 24px 8px;
	}
	.more {
		display: flex;
		gap: 8px;
		margin: 16px 0 4px;
	}
	.more button {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 44px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
</style>
