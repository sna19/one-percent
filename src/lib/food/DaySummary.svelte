<script lang="ts">
	import Sheet from '#lib/Sheet.svelte';
	import Star from '@lucide/svelte/icons/star';
	import { daySummary, fmt, NUTRIENTS, type Entry, type NutrientKey, type SummaryNutrient } from '#lib/food.js';

	/**
	 * «Итог дня» (owner 10.12.2026): which foods gave the day its protein, fibre, minerals and vitamins — and where the
	 * salt and the sugar came from. A food worth keeping gets its star here, the same star as in the search: the
	 * favourites come first there and make the shopping list the owner builds himself.
	 */
	interface Props {
		title: string;
		entries: Entry[];
		favorites: string[];
		dailyOf: (k: NutrientKey) => number | null;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onclose: () => void;
	}
	let { title, entries, favorites, dailyOf, post, onclose }: Props = $props();

	const s = $derived(daySummary(entries, dailyOf));
	const label = (k: NutrientKey) => {
		const l = NUTRIENTS.find((n) => n.key === k)!.label;
		return l[0].toLowerCase() + l.slice(1);
	};
	const num = (v: number) => fmt(v, v < 10 ? 1 : 0);

	let flip = $state<Record<string, boolean>>({});
	let error = $state<string | null>(null);
	const starred = $derived(new Set(favorites));
	const isStar = (ref: string) => flip[ref] ?? starred.has(ref);
	async function star(ref: string) {
		const on = !isStar(ref);
		flip[ref] = on;
		error = (await post({ action: 'favorite', ref, on })).error;
		delete flip[ref];
	}
</script>

{#snippet starBtn(ref: string | null, name: string)}
	{#if ref}
		{@const on = isStar(ref)}
		<button class="star" class:on onclick={() => star(ref)} aria-pressed={on} aria-label="{on ? 'Убрать из избранного' : 'В избранное'}: {name}" title={on ? 'Убрать из избранного' : 'В избранное'}><Star size={18} /></button>
	{/if}
{/snippet}

{#snippet block(n: SummaryNutrient, stars: boolean)}
	<section class="nut" aria-label={n.label}>
		<h4>
			<span>{n.label}</span>
			<small class="num">{num(n.total)} {n.unit}{#if n.pct !== null}{` · ${n.pct}% ${n.limit ? 'предела' : 'нормы'}`}{/if}</small>
		</h4>
		<ul>
			{#each n.top as f (f.name)}
				<li>
					<span class="fn" dir="auto">{f.name}</span>
					<small class="num">{num(f.value)} {n.unit} · {f.share}%</small>
					{#if stars}{@render starBtn(f.ref, f.name)}{/if}
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<Sheet {title} {onclose} tall>
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	{#if !entries.length}
		<p class="muted">Пока ничего не записано.</p>
	{:else}
		<p class="muted small">Кто дал больше всего полезного. <Star size={14} /> — в избранное: в поиске будет первым.</p>

		{#if s.heroes.length}
			<h3>Лучшие продукты дня</h3>
			<ol class="heroes">
				{#each s.heroes as h (h.name)}
					<li>
						<span class="hn">
							<span class="fn" dir="auto">{h.name}</span>
							<small>{h.best.map((b) => `${label(b.key)} ${b.pct}%`).join(' · ')}</small>
						</span>
						<small class="num kc">{fmt(h.kcal)} ккал</small>
						{@render starBtn(h.ref, h.name)}
					</li>
				{/each}
			</ol>
		{/if}

		{#if s.good.length}
			<h3>Кто что дал</h3>
			<p class="muted small">Сколько дал продукт и его доля в итоге дня.</p>
			{#each s.good as n (n.key)}{@render block(n, true)}{/each}
		{/if}

		{#if s.limits.length}
			<h3>Откуда соль, сахар, жиры</h3>
			{#each s.limits as n (n.key)}{@render block(n, false)}{/each}
		{/if}
		<p class="muted small">Если у продукта нутриент не измерен, он не считается.</p>
	{/if}
</Sheet>

<style>
	h3 {
		margin: 18px 0 6px;
		font-size: 1rem;
	}
	h4 {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 8px;
		margin: 0 0 2px;
		font-size: 0.95rem;
		font-weight: 600;
	}
	h4 small,
	li small {
		color: var(--muted);
		font-weight: normal;
		white-space: nowrap;
	}
	ol,
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		border-block-end: 1px solid var(--line, rgba(127, 127, 127, 0.2));
	}
	li:last-child {
		border-block-end: none;
	}
	.fn {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.hn {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding-block: 6px;
	}
	.hn small {
		color: var(--muted);
		white-space: normal;
	}
	.nut {
		margin-block: 10px;
	}
	.star {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin-inline-end: -10px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.star.on {
		color: #e0a100;
	}
	.star.on :global(svg) {
		fill: currentColor;
	}
	.small {
		font-size: 0.85rem;
	}
	.muted {
		color: var(--muted);
	}
	.small :global(svg) {
		vertical-align: -2px;
	}
	.err {
		color: var(--danger, #c0392b);
	}
</style>
