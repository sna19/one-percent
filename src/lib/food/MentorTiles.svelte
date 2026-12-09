<script lang="ts">
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Activity from '@lucide/svelte/icons/activity';
	import CandyOff from '@lucide/svelte/icons/candy-off';
	import Candy from '@lucide/svelte/icons/candy';
	import ShoppingBasket from '@lucide/svelte/icons/shopping-basket';
	import Utensils from '@lucide/svelte/icons/utensils';
	import type { AdviceView } from '#lib/food.js';

	/**
	 * The mentor's doors, one tap each: the three aims (pressure, vessels, sugar), the sweet craving, the shop, eating
	 * out — whatever the situation, a better choice is a tap away. «Сладкое» lights up in the evening.
	 */
	interface Props {
		onopen: (v: AdviceView) => void;
	}
	let { onopen }: Props = $props();
	const evening = new Date().getHours() >= 18;
	const TILES = [
		{ v: 'bp', label: 'Давление', Icon: HeartPulse },
		{ v: 'vessels', label: 'Сосуды', Icon: Activity },
		{ v: 'sugar', label: 'Сахар', Icon: CandyOff },
		{ v: 'sweet', label: 'Сладкое', Icon: Candy },
		{ v: 'shop', label: 'Купить', Icon: ShoppingBasket },
		{ v: 'out', label: 'Вне дома', Icon: Utensils }
	] as const;
</script>

<div class="tiles">
	{#each TILES as t (t.v)}
		<button class="tile" class:hot={t.v === 'sweet' && evening} onclick={() => onopen(t.v)}>
			<span class="ic" aria-hidden="true"><t.Icon size={20} /></span>
			<span>{t.label}</span>
		</button>
	{/each}
</div>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
		margin-top: 8px;
	}
	@media (min-width: 600px) {
		.tiles {
			grid-template-columns: repeat(6, 1fr);
		}
	}
	.tile {
		display: grid;
		justify-items: center;
		gap: 4px;
		min-height: 64px;
		padding: 8px 4px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.ic {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink-teal) 14%, transparent);
		color: var(--ink-teal);
	}
	/* in the evening the sweet is near: the tile says so */
	.tile.hot {
		border-color: var(--ink-amber);
		background: color-mix(in srgb, var(--ink-amber) 10%, transparent);
		font-weight: 600;
	}
	.tile.hot .ic {
		background: color-mix(in srgb, var(--ink-amber) 22%, transparent);
		color: var(--ink-amber);
	}
</style>
