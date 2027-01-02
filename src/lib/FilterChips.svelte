<script lang="ts" generics="K extends string | number">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import Folders from '@lucide/svelte/icons/folders';
	import Check from '@lucide/svelte/icons/check';
	import Sheet from './Sheet.svelte';

	/**
	 * One row of filter chips: «Все · N» and one chip per option with its count; a second tap on a chip clears it.
	 * Shared by «Память» — its cloud (by folder) and a folder of words (by language, owner 29.12.2026: «как я фильтрую
	 * быстро и легко по языку?»). The choice is always in sight: a filter is never hidden.
	 * 2.1.2027 (owner): «выбрать папку ещё одним способом, а не только бесконечным свайпом через все папки — с крайне
	 * левой стороны иконка открывает список папок, все в одном». With `pick` a button before the chips opens every
	 * option in one list; the chosen chip is scrolled into sight.
	 */
	interface Props {
		options: { key: K; label: string; n: number }[];
		value: K | null;
		total: number;
		label: string;
		/** a picture before an option's name (a folder's image) */
		icon?: Snippet<[K]>;
		/** the first chip's name (two rows of chips must not both say «Все») */
		all?: string;
		/** the title of the one-list picker; without it there is no picker (a short row needs none) */
		pick?: string;
	}
	let { options, value = $bindable(null), total, label, icon, all = 'Все', pick }: Props = $props();

	let row = $state<HTMLDivElement | undefined>();
	let picking = $state(false);
	async function choose(k: K | null) {
		value = k;
		picking = false;
		await tick();
		row?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
	}
</script>

<div class="chips" role="radiogroup" aria-label={label} bind:this={row}>
	{#if pick}
		<button class="list" aria-label="{pick}: все одним списком" title="Все одним списком" onclick={() => (picking = true)}><Folders size={18} /></button>
	{/if}
	<button role="radio" aria-checked={value === null} class:on={value === null} onclick={() => (value = null)}>{all} · {total}</button>
	{#each options as o (o.key)}
		<button role="radio" aria-checked={value === o.key} class:on={value === o.key} onclick={() => (value = value === o.key ? null : o.key)}>
			{#if icon}{@render icon(o.key)}{/if}{o.label} · {o.n}
		</button>
	{/each}
</div>

{#if picking && pick}
	<Sheet title={pick} onclose={() => (picking = false)}>
		<ul class="pick" role="radiogroup" aria-label={pick}>
			<li>
				<button role="radio" aria-checked={value === null} onclick={() => choose(null)}><span class="name">{all}</span><span class="n">{total}</span>{#if value === null}<Check size={18} />{/if}</button>
			</li>
			{#each options as o (o.key)}
				<li>
					<button role="radio" aria-checked={value === o.key} onclick={() => choose(o.key)}
						>{#if icon}{@render icon(o.key)}{/if}<span class="name">{o.label}</span><span class="n">{o.n}</span>{#if value === o.key}<Check size={18} />{/if}</button
					>
				</li>
			{/each}
		</ul>
	</Sheet>
{/if}

<style>
	.chips {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		scrollbar-width: none;
		margin: 0 0 12px;
		padding-bottom: 2px;
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
	button {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 14px;
		white-space: nowrap;
		cursor: pointer;
	}
	/* the one-list picker: first, square, sticks to the left while the chips scroll */
	button.list {
		position: sticky;
		left: 0;
		z-index: 1;
		width: 36px;
		padding: 0;
		justify-content: center;
		/* covers the chips passing under it, and fades them out on its right */
		box-shadow: 0 0 0 6px var(--bg);
	}
	button.list::after {
		content: '';
		position: absolute;
		top: -6px;
		bottom: -6px;
		left: calc(100% + 6px);
		width: 18px;
		background: linear-gradient(to right, var(--bg) 35%, transparent);
		pointer-events: none;
	}
	.pick {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.pick button {
		width: 100%;
		min-height: 48px;
		padding: 0 4px;
		gap: 10px;
		border: none;
		border-bottom: 1px solid var(--line);
		border-radius: 0;
		background: none;
		font-size: 16px;
		text-align: start;
	}
	.pick .name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.pick .n {
		color: var(--muted);
		font-size: 14px;
	}
	.pick button[aria-checked='true'] {
		font-weight: 700;
	}
	.chips > button.on {
		background: var(--text);
		border-color: var(--text);
		color: var(--bg);
	}
</style>
