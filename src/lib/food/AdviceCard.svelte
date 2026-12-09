<script lang="ts">
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Candy from '@lucide/svelte/icons/candy';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import AdviceList from './AdviceList.svelte';
	import { mealOf, type Advice, type AdviceGoal } from '#lib/food.js';

	/**
	 * «Что съесть сейчас» under the day's numbers (owner 9.12.2026: «В неопределенности я хочу не решать самому, а
	 * обратиться к помощнику одним кликом»): what is left of the calories and what the day lacks, three ideas to write
	 * with one tap, and «Хочется сладкого?» for the evening — the moment to catch before the cookies.
	 */
	interface Props {
		advice: Advice;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onopen: (goal: AdviceGoal) => void;
	}
	let { advice, post, onopen }: Props = $props();
	const hour = new Date().getHours();
	const meal = mealOf(hour);
</script>

<div class="advice">
	<div class="ah">
		<span class="spark" aria-hidden="true"><Sparkles size={18} /></span>
		<h2>Что съесть</h2>
		<button class="more" onclick={() => onopen('now')}>Ещё идеи <ChevronRight size={16} /></button>
	</div>
	<p class="title">{advice.title}</p>
	{#if advice.note}<p class="note">{advice.note}</p>{/if}
	{#if advice.lacks.length}
		<div class="lacks">
			{#each advice.lacks as l (l.text)}
				<button class="lack" onclick={() => onopen(l.goal)}>{l.text}</button>
			{/each}
		</div>
	{/if}
	<AdviceList items={advice.items} {meal} {post} />
	<button class="sweet" class:evening={hour >= 18} onclick={() => onopen('sweet')}><Candy size={18} />Хочется сладкого?</button>
</div>

<style>
	.ah {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.spark {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink-amber) 20%, transparent);
		color: var(--ink-amber);
	}
	h2 {
		flex: 1;
		margin: 0;
		font-size: 17px;
	}
	.more {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.title {
		margin: 6px 0 0;
		font-size: 15px;
		font-weight: 700;
	}
	.note {
		margin: 2px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	.lacks {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 8px 0 2px;
	}
	.lack {
		min-height: 32px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 16px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.sweet {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		width: 100%;
		min-height: 44px;
		margin-top: 6px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	/* in the evening the sweet is near: the button says so */
	.sweet.evening {
		border-color: var(--ink-amber);
		background: color-mix(in srgb, var(--ink-amber) 10%, transparent);
		font-weight: 600;
	}
</style>
