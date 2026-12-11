<script lang="ts">
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { onMount } from 'svelte';
	import AdviceList from './AdviceList.svelte';
	import MentorTiles from './MentorTiles.svelte';
	import { mealOf, type Advice, type AdviceView } from '#lib/food.js';

	/**
	 * «Что съесть сейчас» under the day's numbers (owner 9.12.2026: «В неопределенности я хочу не решать самому, а
	 * обратиться к помощнику одним кликом»): what is left of the calories and what the day lacks, three ideas to write
	 * with one tap; then the mentor's doors — pressure, vessels, sugar, the sweet craving (lit in the evening, the moment
	 * to catch before the cookies), the shop, eating out.
	 */
	interface Props {
		advice: Advice;
		post: (body: Record<string, unknown>) => Promise<{ error: string | null; id?: number }>;
		onopen: (v: AdviceView) => void;
	}
	let { advice, post, onopen }: Props = $props();
	const hour = new Date().getHours();
	const meal = mealOf(hour);

	/** folded by default (owner 11.12.2026: «Что съесть торчит, и я им не пользуюсь. Давай его свернём. Если захочу — открою») */
	const OPEN = 'food-advice-open';
	let open = $state(false);
	onMount(() => {
		try {
			open = localStorage.getItem(OPEN) === '1';
		} catch {
			/* nothing kept */
		}
	});
	function toggle() {
		open = !open;
		try {
			if (open) localStorage.setItem(OPEN, '1');
			else localStorage.removeItem(OPEN);
		} catch {
			/* a private window */
		}
	}
</script>

<div class="advice">
	<div class="ah">
		<button class="fold" aria-expanded={open} onclick={toggle}>
			<span class="spark" aria-hidden="true"><Sparkles size={18} /></span>
			<h2>Что съесть</h2>
			<span class="chev" class:open aria-hidden="true"><ChevronDown size={18} /></span>
		</button>
		{#if open}<button class="more" onclick={() => onopen('now')}>Ещё идеи <ChevronRight size={16} /></button>{/if}
	</div>
	{#if open}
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
	<MentorTiles {onopen} />
	{/if}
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
	.fold {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	h2 {
		margin: 0;
		font-size: 17px;
	}
	.chev {
		display: grid;
		color: var(--muted);
		transform: rotate(-90deg);
		transition: transform 0.15s;
	}
	.chev.open {
		transform: none;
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
</style>
