<script lang="ts">
	import Carrot from '@lucide/svelte/icons/carrot';
	import Apple from '@lucide/svelte/icons/apple';
	import Salad from '@lucide/svelte/icons/salad';
	import Bean from '@lucide/svelte/icons/bean';
	import Egg from '@lucide/svelte/icons/egg';
	import Fish from '@lucide/svelte/icons/fish';
	import Milk from '@lucide/svelte/icons/milk';
	import Nut from '@lucide/svelte/icons/nut';
	import Wheat from '@lucide/svelte/icons/wheat';
	import Cherry from '@lucide/svelte/icons/cherry';
	import Citrus from '@lucide/svelte/icons/citrus';
	import Grape from '@lucide/svelte/icons/grape';
	import Leaf from '@lucide/svelte/icons/leaf';
	import Drumstick from '@lucide/svelte/icons/drumstick';
	import Banana from '@lucide/svelte/icons/banana';
	import Candy from '@lucide/svelte/icons/candy';
	import Soup from '@lucide/svelte/icons/soup';
	import Coffee from '@lucide/svelte/icons/coffee';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import Check from '@lucide/svelte/icons/check';
	import { amountText, fmt, isoRuns, MEALS, type AdviceGoal, type AdviceItem, type Meal } from '#lib/food.js';
	import FoodTags from './FoodTags.svelte';

	/**
	 * The ideas of «Что съесть», the same on the day screen and in the sheet: what, how much, what it adds to what the
	 * day lacks, how to eat it. «+» writes it into the meal by the clock — one tap, «Отменить» right there — and teaches
	 * the advice it was good; «×» puts it off for a few days, and it comes up less.
	 */
	interface Props {
		items: AdviceItem[];
		meal: Meal;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		/** after a write or a «не сейчас»: the list is asked again */
		onchange?: () => void;
		/** the button the ideas came from: a food taken is learned for it */
		goal?: AdviceGoal;
	}
	let { items, meal, post, onchange, goal = 'now' }: Props = $props();

	const ICON = { carrot: Carrot, apple: Apple, salad: Salad, bean: Bean, egg: Egg, fish: Fish, milk: Milk, nut: Nut, wheat: Wheat, cherry: Cherry, citrus: Citrus, grape: Grape, leaf: Leaf, drumstick: Drumstick, banana: Banana, candy: Candy, soup: Soup, cup: Coffee };
	const mealName = $derived(MEALS.find((x) => x.key === meal)!.label.toLowerCase());

	let done = $state<{ id: number; text: string } | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);

	async function add(i: AdviceItem) {
		if (busy) return;
		busy = true;
		const r = await post({ action: 'add', meal, ref: i.ref, amount: i.amount, portion: i.portion, advice: true, goal });
		busy = false;
		error = r.error;
		if (!r.error && r.id) done = { id: r.id, text: `${i.name} · ${fmt(i.kcal)} ккал → ${mealName}` };
		onchange?.();
	}
	async function skip(i: AdviceItem) {
		if (busy) return;
		busy = true;
		error = (await post({ action: 'adviceSkip', ref: i.ref })).error;
		busy = false;
		onchange?.();
	}
	async function undo() {
		if (!done) return;
		const r = await post({ action: 'delete', id: done.id });
		error = r.error;
		if (!r.error) done = null;
		onchange?.();
	}
</script>

{#if done}
	<p class="done" role="status"><Check size={16} /><span>{done.text}</span><button class="link" onclick={undo}>Отменить</button></p>
{/if}
{#if error}<p class="err" role="alert">{error}</p>{/if}
<ul class="ideas">
	{#each items as i (i.ref)}
		{@const Icon = ICON[i.icon]}
		<li>
			<span class="pic" aria-hidden="true"><Icon size={22} /></span>
			<div class="body">
				<div class="head">
					<b dir="auto">{i.name}</b>
					<span class="kc num">{fmt(i.kcal)} ккал</span>
				</div>
				<small class="amt">{amountText(i.amount, i.portion, i.grams)}{#if i.mine}{' · '}<span class="mine">ваше</span>{/if}</small>
				{#if i.gains.length}<p class="gains">{i.gains.map((g) => g.text).join(' · ')}</p>{/if}
				<p class="tip">{isoRuns(i.tip)}</p>
				<FoodTags tags={i.tags.filter((t) => t === 'salty' || t === 'sweet' || t === 'fatty')} />
			</div>
			<div class="acts">
				<button class="add" onclick={() => add(i)} disabled={busy} aria-label="Записать: {i.name}, {amountText(i.amount, i.portion, i.grams)}" title="Записать"><Plus size={22} /></button>
				<button class="skip" onclick={() => skip(i)} disabled={busy} aria-label="Не сейчас: {i.name}" title="Не сейчас"><X size={18} /></button>
			</div>
		</li>
	{:else}
		<li class="none">Сейчас подобрать нечего — всё нужное уже есть.</li>
	{/each}
</ul>

<style>
	.ideas {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
	}
	li:last-child {
		border-bottom: none;
	}
	.pic {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink-teal) 14%, transparent);
		color: var(--ink-teal);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		align-items: baseline;
	}
	.head b {
		font-size: 15px;
		overflow-wrap: anywhere;
	}
	.kc {
		flex: none;
		font-size: 13px;
		color: var(--muted);
	}
	.amt {
		font-size: 12px;
		color: var(--muted);
	}
	.mine {
		color: var(--ink-teal);
		font-weight: 600;
	}
	.gains {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: color-mix(in srgb, var(--ink-green) 80%, var(--text));
	}
	.tip {
		margin: 0;
		font-size: 13px;
		line-height: 1.35;
	}
	.acts {
		flex: none;
		display: grid;
		gap: 2px;
		justify-items: center;
	}
	.add,
	.skip {
		display: grid;
		place-items: center;
		width: 44px;
		height: 40px;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--link);
		cursor: pointer;
	}
	.skip {
		height: 32px;
		color: var(--muted);
	}
	.none {
		color: var(--muted);
		font-size: 14px;
	}
	.done {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 4px 0;
		font-size: 14px;
	}
	.done span {
		flex: 1;
		min-width: 0;
	}
	.link {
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
</style>
