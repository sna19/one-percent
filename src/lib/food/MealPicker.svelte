<script lang="ts">
	import Segmented from '#lib/Segmented.svelte';
	import { MEALS, type Meal } from '#lib/food.js';

	/** the meal of an entry: one segmented row, the same in every food form */
	let { value = $bindable() }: { value: Meal } = $props();
</script>

<Segmented bind:value={() => value, (v) => (value = v ?? value)} options={MEALS} label="Приём пищи" />
