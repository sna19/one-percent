<script lang="ts">
	import { MEALS, type Meal } from '#lib/food.js';

	/** the meal of an entry: one segmented row, the same in every food form */
	let { value = $bindable() }: { value: Meal } = $props();
</script>

<div class="meals" role="radiogroup" aria-label="Приём пищи">
	{#each MEALS as m (m.key)}
		<button role="radio" aria-checked={value === m.key} class:on={value === m.key} onclick={() => (value = m.key)}>{m.label}</button>
	{/each}
</div>

<style>
	.meals {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	button {
		flex: 1;
		min-width: 0;
		min-height: 34px;
		padding: 0 4px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	button.on {
		background: var(--text);
		color: var(--bg);
		font-weight: 700;
	}
</style>
