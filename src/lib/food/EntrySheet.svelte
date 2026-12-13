<script lang="ts">
	import { onMount } from 'svelte';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Sheet from '#lib/Sheet.svelte';
	import AmountForm from './AmountForm.svelte';
	import MealPicker from './MealPicker.svelte';
	import { per100Of, type Entry, type FoodView, type Meal, type Portion } from '#lib/food.js';

	/**
	 * An entry of the diary: its amount, unit and meal, or delete it. The numbers come from the entry itself (what the
	 * food was when it was written); the food's portions, if it is still there, offer the other units.
	 */
	interface Props {
		entry: Entry;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null }>;
		onclose: () => void;
	}
	let { entry, post, onclose }: Props = $props();

	let portions = $state<Portion[] | null>(null);
	// svelte-ignore state_referenced_locally
	const own: Portion[] = entry.portion && entry.grams ? [{ label: entry.portion, grams: Math.round((entry.grams / entry.amount) * 10) / 10 }] : [];
	// svelte-ignore state_referenced_locally
	const per100 = per100Of(entry);
	// svelte-ignore state_referenced_locally
	let meal = $state<Meal>(entry.meal);
	// svelte-ignore state_referenced_locally
	let kcal = $state(String(entry.kcal));
	let error = $state<string | null>(null);
	// svelte-ignore state_referenced_locally
	let lines = $state(entry.lines ?? []);
	/** the food is still known: its tags can be changed */
	let known = $state(false);

	onMount(async () => {
		if (entry.ref === 'quick') return;
		const f: FoodView | null = await fetch(`/api/food/item?ref=${encodeURIComponent(entry.ref)}`)
			.then((r) => (r.ok ? r.json() : null))
			.catch(() => null);
		known = !!f;
		const list = f?.portions ?? [];
		portions = [...own.filter((p) => !list.some((x) => x.label === p.label)), ...list];
	});

	async function update(body: Record<string, unknown>) {
		const e = (await post({ action: 'update', id: entry.id, ...body })).error;
		if (!e) onclose();
		return e;
	}
	async function del() {
		const e = (await post({ action: 'delete', id: entry.id })).error;
		if (!e) onclose();
		return e;
	}
</script>

<Sheet title="Запись" {onclose}>
	{#if per100 && entry.ref !== 'quick'}
		{#if portions}
			<AmountForm name={entry.name} {per100} {portions} tags={entry.tags} {lines} ref={known ? entry.ref : null} onlines={(l) => (lines = l)} amount={entry.amount} portion={entry.portion} meal={entry.meal} submit="Сохранить" onsubmit={update} ondelete={del} />
		{/if}
	{:else}
		<div class="quick">
			<div class="head">
				<b dir="auto">{entry.name}</b>
				<button class="icon" onclick={async () => (error = await del())} aria-label="Удалить запись" title="Удалить"><Trash2 size={20} /></button>
			</div>
			<label class="big"><span>Калории</span><input inputmode="numeric" bind:value={kcal} /><span>ккал</span></label>
			<MealPicker bind:value={meal} />
			{#if error}<p class="err" role="alert">{error}</p>{/if}
			<button class="primary" disabled={!(Number(kcal) > 0)} onclick={async () => (error = await update({ meal, kcal: Number(kcal) }))}>Сохранить</button>
		</div>
	{/if}
</Sheet>

<style>
	.quick {
		display: grid;
		gap: 12px;
		padding: 4px 0 8px;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 17px;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.big {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--muted);
	}
	.big input {
		flex: 1;
		min-width: 0;
		min-height: 52px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 26px;
		font-weight: 700;
		text-align: center;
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
