<script lang="ts">
	import Candy from '@lucide/svelte/icons/candy';
	import AdviceList from './AdviceList.svelte';
	import type { AdviceItem, Meal, Tag } from '#lib/food.js';
	import type { DateStr } from '#lib/dates.js';

	/**
	 * The catch before a fall: a sweet food chosen (or a salty, fatty snack) brings up a few lighter things that answer
	 * the same wish — the advice's «Сладкое» for sweet, what the day lacks for the rest. One tap takes one of them
	 * instead; nothing stops the chosen food from being written.
	 */
	interface Props {
		/** the food that was reached for */
		food: { ref: string; tags: Tag[] };
		meal: Meal;
		date: DateStr;
		today: DateStr;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		/** after one of them is written */
		onchange?: () => void;
	}
	let { food, meal, date, today, post, onchange }: Props = $props();

	const sweet = $derived(food.tags.includes('sweet'));
	let items = $state<AdviceItem[]>([]);

	async function load() {
		const goal = sweet ? 'sweet' : 'now';
		const r = await fetch(`/api/food/advice?date=${date}&today=${today}&hour=${new Date().getHours()}&goal=${goal}&limit=4`).catch(() => undefined);
		const a = r?.ok ? await r.json() : null;
		items = ((a?.items ?? []) as AdviceItem[]).filter((i) => i.ref !== food.ref).slice(0, 3);
	}
	$effect(() => {
		void food.ref;
		load();
	});
</script>

{#if items.length}
	<section class="swap" aria-label="Легче">
		<h3><span class="ic" aria-hidden="true"><Candy size={18} /></span>{sweet ? 'Хочется сладкого? Есть легче' : 'Перекус полегче'}</h3>
		<AdviceList {items} {meal} {post} onchange={() => (load(), onchange?.())} />
	</section>
{/if}

<style>
	.swap {
		margin-top: 16px;
		padding: 12px 12px 4px;
		border-radius: 14px;
		background: color-mix(in srgb, var(--ink-amber) 10%, transparent);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 4px;
		font-size: 15px;
	}
	.ic {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink-amber) 22%, transparent);
		color: var(--ink-amber);
	}
</style>
