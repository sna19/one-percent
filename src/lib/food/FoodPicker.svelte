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
	import Camera from '@lucide/svelte/icons/camera';
	import Star from '@lucide/svelte/icons/star';
	import Sheet from '#lib/Sheet.svelte';
	import AmountForm from './AmountForm.svelte';
	import CustomFoodForm from './CustomFoodForm.svelte';
	import QuickForm from './QuickForm.svelte';
	import QuickAdd from './QuickAdd.svelte';
	import FoodTags from './FoodTags.svelte';
	import MealPicker from './MealPicker.svelte';
	import FoodSwap from './FoodSwap.svelte';
	import RedLines from './RedLines.svelte';
	import type { FoodTag } from '#lib/redlines.js';
	import { amountText, fmt, iso, MEALS, type Meal, type QuickFood, type Recent, type Tag } from '#lib/food.js';
	import type { DateStr } from '#lib/dates.js';

	/**
	 * «Добавить еду»: what was eaten before comes first, with «+» that writes it again as last time — the most
	 * common entry is one tap; a word finds a food among the owner's own, the everyday ones and the whole USDA
	 * catalog; a tap on a food asks how much. «Калории» writes a number without a food (a restaurant, a guess),
	 * «Новый продукт» — from a label, typed or photographed (the camera beside the search: a food not in the bank is
	 * one photo away). Hebrew names find the everyday foods too. The sheet stays open for the next food of the meal.
	 * A sweet food, a salty one, a fatty snack brings up better ones beside it — before it is written, and after a
	 * one-tap «+», with «Отменить» for it. A star marks a food eaten all the time (owner 10.12.2026): the starred come
	 * first in «Недавние», and the star tab before it holds them alone; a search shows only what it found.
	 */
	interface Props {
		meal: Meal;
		date: DateStr;
		today: DateStr;
		recent: Recent[];
		/** the starred foods, as «Недавние» shows them */
		favorites: Recent[];
		quick: QuickFood[];
		custom: FoodView[];
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onclose: () => void;
	}
	let { meal: m0, date, today, recent, favorites, quick, custom, post, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let meal = $state<Meal>(m0);
	let view = $state<'list' | 'amount' | 'quick' | 'custom'>('list');
	// svelte-ignore state_referenced_locally
	let list = $state<'fav' | 'recent' | 'mine' | 'all'>(recent.length || favorites.length ? 'recent' : 'all');
	const starred = $derived(new Set(favorites.map((r) => r.ref)));
	/** «Недавние»: the starred first, then what was eaten before and is not starred */
	const others = $derived(recent.filter((r) => !starred.has(r.ref)));
	/** the star changes at once; the server's answer brings the lists */
	let flip = $state<Record<string, boolean>>({});
	const isStar = (ref: string) => flip[ref] ?? starred.has(ref);
	async function star(ref: string) {
		const on = !isStar(ref);
		flip[ref] = on;
		error = (await post({ action: 'favorite', ref, on })).error;
		delete flip[ref];
	}
	let q = $state('');
	let found = $state<FoodView[] | null>(null);
	let searching = $state(false);
	let all = $state<FoodView[]>(everydayCache ?? []);
	let chosen = $state<{ food: FoodView; amount?: number; portion?: string } | null>(null);
	let added = $state<string | null>(null);
	/** the red lines of what was just written: ⛔ and the reason right after the tap */
	let addedLines = $state<FoodTag[]>([]);
	/** the last one-tap write, while it can be taken back, and what to offer instead of it */
	let last = $state<{ id: number; ref: string; swap: Swap | null } | null>(null);
	type Swap = 'sweet' | 'bp' | 'now';
	/**
	 * What to offer instead: sweet anywhere → «Сладкое»; salty as a snack, or a portion with a fifth of the day's salt
	 * (pickles, olives) → «Давление»; a fatty snack → what the day lacks. Bread and cheese at breakfast are not a fall.
	 */
	const swapOf = (tags: Tag[], m: Meal, naPortion: number | null): Swap | null =>
		tags.includes('sweet') ? 'sweet' : tags.includes('salty') && (m === 'snack' || (naPortion ?? 0) >= 400) ? 'bp' : m === 'snack' && tags.includes('fatty') ? 'now' : null;
	/** sodium of a food's usual portion */
	const naOf = (f: FoodView) => ((f.per100.na ?? 0) * (f.portions[0]?.grams ?? 100)) / 100;
	let error = $state<string | null>(null);
	let editCustom = $state<FoodView | null>(null);
	/** a new food: from a label photo, or named by the words searched */
	let photo = $state<File | null>(null);
	let newName = $state('');
	let camera = $state<HTMLInputElement>();
	function newFood(file: File | null = null) {
		editCustom = null;
		photo = file;
		newName = found && !found.length ? q.trim() : '';
		view = 'custom';
	}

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
		return p ? `${iso(p.label)} · ${fmt(((f.per100.kcal ?? 0) * p.grams) / 100)} ккал` : `100 ${u} · ${fmt(f.per100.kcal)} ккал`;
	};

	async function addRecent(r: Recent) {
		const x = await post({ action: 'add', meal, ref: r.ref, amount: r.amount, portion: r.portion });
		error = x.error;
		if (!error) wrote(`${r.name} · ${fmt(r.kcal)} ккал`, x.id, r.ref, swapOf(r.tags, meal, null), r.lines);
	}
	async function addFood(f: FoodView) {
		const p = f.portions[0];
		const x = await post({ action: 'add', meal, ref: f.ref, amount: p ? 1 : 100, portion: p?.label ?? '' });
		error = x.error;
		if (!error) wrote(`${f.name} · ${fmt(((f.per100.kcal ?? 0) * (p?.grams ?? 100)) / 100)} ккал`, x.id, f.ref, swapOf(f.tags, meal, naOf(f)), f.lines);
	}
	function wrote(text: string, id: number | undefined, ref: string, swap: Swap | null, lines: FoodTag[] = []) {
		added = text;
		addedLines = lines;
		last = id ? { id, ref, swap } : null;
	}
	async function undo() {
		if (!last) return;
		error = (await post({ action: 'delete', id: last.id })).error;
		if (!error) (added = null), (last = null), (addedLines = []);
	}
	async function open(ref: string, amount?: number, portion?: string, fresh = false) {
		const local = fresh ? undefined : [...custom, ...(found ?? []), ...all].find((f) => f.ref === ref);
		const food = local ?? (await fetch(`/api/food/item?ref=${encodeURIComponent(ref)}`).then((r) => (r.ok ? (r.json() as Promise<FoodView>) : null)).catch(() => null));
		if (!food) return void (error = 'Продукт не найден: его удалили?');
		chosen = { food, amount, portion };
		view = 'amount';
	}
	const back = () => ((view = 'list'), (chosen = null), (editCustom = null), (photo = null));
	const title = $derived(view === 'quick' ? 'Калории без продукта' : view === 'custom' ? (editCustom ? 'Свой продукт' : 'Новый продукт') : `Добавить · ${mealLabel}`);
</script>

{#snippet starBtn(ref: string, name: string)}
	{@const on = isStar(ref)}
	<button class="mini star" class:on onclick={() => star(ref)} aria-pressed={on} aria-label="{on ? 'Убрать из избранного' : 'В избранное'}: {name}" title={on ? 'Убрать из избранного' : 'В избранное'}><Star size={18} /></button>
{/snippet}

{#snippet recentRow(r: Recent)}
	<li class="frow">
		<button class="pick" onclick={() => open(r.ref, r.amount, r.portion)}>
			<span class="fn" dir="auto">{r.name}</span>
			<small>{amountText(r.amount, r.portion, r.grams)} · {fmt(r.kcal)} ккал</small>
			<span class="marks"><FoodTags tags={r.tags} limit={3} /><RedLines lines={r.lines ?? []} compact /></span>
		</button>
		{@render starBtn(r.ref, r.name)}
		<button class="add" onclick={() => addRecent(r)} aria-label="Добавить как в прошлый раз: {r.name}" title="Как в прошлый раз"><Plus size={20} /></button>
	</li>
{/snippet}

{#snippet row(f: FoodView)}
	<li class="frow">
		<button class="pick" onclick={() => open(f.ref)}>
			<span class="fn" dir="auto">{f.name}</span>
			<small>{hint(f)}{#if f.sub}{' · '}<bdi>{f.sub}</bdi>{/if}</small>
			<span class="marks"><FoodTags tags={f.tags} limit={3} /><RedLines lines={f.lines ?? []} compact /></span>
		</button>
		{@render starBtn(f.ref, f.name)}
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
			tags={chosen.food.tags}
			lines={chosen.food.lines ?? []}
			ref={chosen.food.ref}
			onlines={(l) => chosen && (chosen.food = { ...chosen.food, lines: l })}
			amount={chosen.amount}
			portion={chosen.portion}
			{meal}
			submit="Добавить"
			onsubmit={async (x) => {
				const e = (await post({ action: 'add', ref: chosen!.food.ref, ...x })).error;
				if (!e) {
					added = chosen!.food.name;
					addedLines = chosen!.food.lines ?? [];
					last = null;
					meal = x.meal;
					back();
				}
				return e;
			}}
		/>
		{@const swap = swapOf(chosen.food.tags, meal, naOf(chosen.food))}
		{#if swap}<FoodSwap food={chosen.food} goal={swap} {meal} {date} {today} {post} />{/if}
	{:else if view === 'quick'}
		<QuickForm
			{meal}
			onsubmit={async (x) => {
				const e = (await post({ action: 'quick', ...x })).error;
				if (!e) {
					added = `${x.name || 'Быстрая запись'} · ${fmt(x.kcal)} ккал`;
					addedLines = [];
					last = null;
					meal = x.meal;
					back();
				}
				return e;
			}}
		/>
	{:else if view === 'custom'}
		<CustomFoodForm
			food={editCustom}
			{photo}
			name={newName}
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
				<input type="search" bind:value={q} dir="auto" placeholder="Продукт: гречка, חומוס, egg…" aria-label="Найти продукт" enterkeyhint="search" />
				<button class="cam" onclick={() => camera?.click()} aria-label="Сфотографировать этикетку — новый продукт" title="Этикетка"><Camera size={20} /></button>
			</label>
			<input class="file" type="file" accept="image/*" capture="environment" bind:this={camera} onchange={(e) => {
					const f = e.currentTarget.files?.[0];
					e.currentTarget.value = '';
					if (f) newFood(f);
				}} />
			<MealPicker bind:value={meal} />
			{#if added}
				<p class="added" role="status">
					<Check size={16} /><span>Записано: {added}</span>
					{#if last}<button class="undo" onclick={undo}>Отменить</button>{/if}
				</p>
				{#if addedLines.length}<RedLines lines={addedLines} />{/if}
			{/if}
			{#if error}<p class="err" role="alert">{error}</p>{/if}
			{#if last?.swap}<FoodSwap food={last} goal={last.swap} {meal} {date} {today} {post} />{/if}
		</div>

		{#if found !== null}
			{#if found.length}
				<ul class="list">
					{#each found as f (f.ref)}{@render row(f)}{/each}
				</ul>
				<p class="muted small">Частые продукты ищутся по-русски и на иврите; остальное — база USDA, по-английски («chicken», «rice»).</p>
			{:else if !searching}
				<p class="muted center">Ничего не нашлось. Сфотографируйте этикетку или добавьте продукт сами — он останется в «Мои».</p>
				<div class="more first">
					<button onclick={() => camera?.click()}><Camera size={18} />Этикетка</button>
					<button onclick={() => newFood()}><PackagePlus size={18} /><span>«<bdi>{q.trim()}</bdi>» вручную</span></button>
				</div>
			{/if}
		{:else}
			<QuickAdd {quick} {meal} {post} />
			<div class="seg" role="tablist" aria-label="Список">
				<button role="tab" class="favtab" aria-selected={list === 'fav'} class:on={list === 'fav'} onclick={() => (list = 'fav')} aria-label="Избранное" title="Избранное"><Star size={18} /></button>
				<button role="tab" aria-selected={list === 'recent'} class:on={list === 'recent'} onclick={() => (list = 'recent')}>Недавние</button>
				<button role="tab" aria-selected={list === 'mine'} class:on={list === 'mine'} onclick={() => (list = 'mine')}>Мои</button>
				<button role="tab" aria-selected={list === 'all'} class:on={list === 'all'} onclick={() => (list = 'all')}>Продукты</button>
			</div>
			{#if list === 'fav'}
				{#if favorites.length}
					<ul class="list">
						{#each favorites as r (r.ref)}{@render recentRow(r)}{/each}
					</ul>
				{:else}
					<p class="muted center">Отметьте <Star size={14} /> продукты, которые едите постоянно: они будут здесь и первыми в «Недавних».</p>
				{/if}
			{:else if list === 'recent'}
				{#if recent.length || favorites.length}
					<ul class="list">
						{#each favorites as r (r.ref)}{@render recentRow(r)}{/each}
						{#each others as r (r.ref + r.name)}{@render recentRow(r)}{/each}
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
					<p class="muted center">Свои продукты — с этикетки: сфотографируйте её или введите калории, белки, жиры, углеводы и соль на 100 г.</p>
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
			<button onclick={() => camera?.click()}><Camera size={18} />Этикетка</button>
			<button onclick={() => newFood()}><PackagePlus size={18} />Вручную</button>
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
	.marks {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}
	.added {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: 14px;
	}
	.added span {
		flex: 1;
		min-width: 0;
	}
	.undo {
		flex: none;
		min-height: 32px;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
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
	.star.on {
		color: #e0a100;
	}
	.star.on :global(svg) {
		fill: currentColor;
	}
	/* the star tab: a short way to the favourites, before «Недавние» */
	.seg .favtab {
		flex: 0 0 48px;
		display: grid;
		place-items: center;
	}
	.seg .favtab.on {
		color: #e0a100;
	}
	.seg .favtab.on :global(svg) {
		fill: currentColor;
	}
	.center :global(svg) {
		vertical-align: -2px;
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
	.more.first {
		margin-top: 0;
	}
	.file {
		display: none;
	}
	.cam {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		margin-right: -8px;
		border: none;
		background: none;
		color: var(--text);
		cursor: pointer;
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
