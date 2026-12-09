<script lang="ts">
	import Salad from '@lucide/svelte/icons/salad';
	import Carrot from '@lucide/svelte/icons/carrot';
	import Apple from '@lucide/svelte/icons/apple';
	import Droplet from '@lucide/svelte/icons/droplet';
	import Sparkle from '@lucide/svelte/icons/sparkle';
	import Check from '@lucide/svelte/icons/check';
	import { fmt, MEALS, type Meal, type QuickFood, type Recent } from '#lib/food.js';

	/**
	 * «Одним касанием» (owner 9.12.2026: «быструю возможность добавления овощей. Также быстро добавить те что я чаще
	 * всего ем»): a chip writes a food into the meal at once — the salad, the vegetables, a fruit, the dressing, and the
	 * foods eaten most often, as last time. What was written can be taken back right there. The day screen (the meal by
	 * the clock) and the «Добавить еду» sheet (its meal) show the same chips.
	 */
	interface Props {
		quick: QuickFood[];
		/** the foods eaten before, the most frequent first; empty — no row */
		frequent?: Recent[];
		meal: Meal;
		/** the meal's name beside the title, when it is not chosen right above */
		showMeal?: boolean;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
	}
	let { quick, frequent = [], meal, showMeal = false, post }: Props = $props();

	const ICON = { salad: Salad, carrot: Carrot, apple: Apple, droplet: Droplet, sparkle: Sparkle };
	/** a food eaten twice or more is «often»; the one-tap foods are not repeated there */
	const often = $derived(frequent.filter((r) => r.times > 1 && !quick.some((q) => q.ref === r.ref)).slice(0, 8));
	const mealName = $derived(MEALS.find((x) => x.key === meal)!.label);

	let done = $state<{ id: number; text: string } | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);

	async function add(x: { ref: string; name: string; amount: number; portion: string; kcal: number }) {
		if (busy) return;
		busy = true;
		const r = await post({ action: 'add', meal, ref: x.ref, amount: x.amount, portion: x.portion });
		busy = false;
		error = r.error;
		done = r.error || !r.id ? null : { id: r.id, text: `${x.name} · ${fmt(x.kcal)} ккал → ${mealName.toLowerCase()}` };
	}
	async function undo() {
		if (!done) return;
		const r = await post({ action: 'delete', id: done.id });
		error = r.error;
		if (!r.error) done = null;
	}
</script>

<div class="qa">
	<p class="qh">Одним касанием{#if showMeal}<span class="muted">{` · ${mealName.toLowerCase()}`}</span>{/if}</p>
	<div class="chips" role="group" aria-label="Овощи, фрукт и заправка одним касанием">
		{#each quick as q (q.ref)}
			{@const Icon = ICON[q.icon]}
			<button class="chip" onclick={() => add(q)} disabled={busy} aria-label="Записать: {q.name}, {q.portion}, {fmt(q.kcal)} ккал">
				<Icon size={18} /><span>{q.label}</span><small class="num">{q.kcal ? fmt(q.kcal) : `${fmt(q.grams, 1)} г`}</small>
			</button>
		{/each}
	</div>
	{#if often.length}
		<div class="chips" role="group" aria-label="Частые продукты одним касанием">
			{#each often as r (r.ref + r.name)}
				<button class="chip often" onclick={() => add(r)} disabled={busy} aria-label="Записать как в прошлый раз: {r.name}, {fmt(r.kcal)} ккал">
					<span dir="auto">{r.name}</span><small class="num">{fmt(r.kcal)}</small>
				</button>
			{/each}
		</div>
	{/if}
	{#if done}
		<p class="done" role="status"><Check size={16} /><span>{done.text}</span><button class="link" onclick={undo}>Отменить</button></p>
	{/if}
	{#if error}<p class="err" role="alert">{error}</p>{/if}
</div>

<style>
	.qa {
		display: grid;
		gap: 8px;
		min-width: 0;
	}
	.qh {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
	}
	/* one line that scrolls sideways: the chips keep their size on a phone */
	.chips {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		scrollbar-width: none;
		/* to the edges of the card or the sheet around */
		margin: 0 calc(-1 * var(--bleed, 16px));
		padding: 0 var(--bleed, 16px);
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
	/* a mouse does not scroll sideways: on a wide screen the chips wrap */
	@media (min-width: 600px) {
		.chips {
			flex-wrap: wrap;
			overflow: visible;
			margin: 0;
			padding: 0;
		}
	}
	.chip {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		max-width: 220px;
		min-height: 40px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.chip :global(svg) {
		flex: none;
		color: var(--ink-teal);
	}
	.chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip small {
		flex: none;
		font-size: 12px;
		color: var(--muted);
	}
	.chip:disabled {
		opacity: 0.6;
	}
	.done {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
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
	.muted {
		color: var(--muted);
		font-weight: 400;
	}
</style>
