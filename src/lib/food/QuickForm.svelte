<script lang="ts">
	import { type Meal } from '#lib/food.js';
	import MealPicker from './MealPicker.svelte';

	/** Calories without a food — a restaurant, a guess: a guess written down is better than a day not written. */
	interface Props {
		meal: Meal;
		onsubmit: (x: { meal: Meal; kcal: number; p: number | null; f: number | null; c: number | null; name: string }) => Promise<string | null>;
	}
	let { meal: m0, onsubmit }: Props = $props();
	// svelte-ignore state_referenced_locally
	let meal = $state<Meal>(m0);
	let kcal = $state('');
	let p = $state('');
	let f = $state('');
	let c = $state('');
	let name = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	const num = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : null);
	const valid = $derived((num(kcal) ?? 0) > 0);

	async function go() {
		if (!valid || busy) return;
		busy = true;
		error = await onsubmit({ meal, kcal: num(kcal)!, p: num(p), f: num(f), c: num(c), name: name.trim() });
		busy = false;
	}
</script>

<div class="qf">
	<label class="big">
		<span>Калории</span>
		<!-- svelte-ignore a11y_autofocus -->
		<input class="num" inputmode="numeric" bind:value={kcal} placeholder="0" autofocus onkeydown={(e) => e.key === 'Enter' && go()} />
		<span class="u">ккал</span>
	</label>
	<input class="name" bind:value={name} maxlength="80" placeholder="Что это было (необязательно)" aria-label="Название" />
	<details>
		<summary>Белки, жиры, углеводы</summary>
		<div class="three">
			<label><span>Белки, г</span><input inputmode="decimal" bind:value={p} /></label>
			<label><span>Жиры, г</span><input inputmode="decimal" bind:value={f} /></label>
			<label><span>Углеводы, г</span><input inputmode="decimal" bind:value={c} /></label>
		</div>
	</details>
	<MealPicker bind:value={meal} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<button class="primary" onclick={go} disabled={!valid || busy}>Добавить</button>
</div>

<style>
	.qf {
		display: grid;
		gap: 12px;
		padding: 4px 0 8px;
	}
	.big {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.big span {
		color: var(--muted);
	}
	.big input {
		flex: 1;
		min-width: 0;
		min-height: 52px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 26px;
		font-weight: 700;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	input {
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	summary {
		min-height: 36px;
		color: var(--muted);
		font-size: 14px;
		cursor: pointer;
	}
	.three {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
		margin-top: 6px;
	}
	.three label {
		display: grid;
		gap: 2px;
		font-size: 12px;
		color: var(--muted);
	}
	.three input {
		width: 100%;
		box-sizing: border-box;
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
