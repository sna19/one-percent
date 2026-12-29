<script lang="ts" generics="K extends string | number">
	import type { Snippet } from 'svelte';

	/**
	 * One row of filter chips: «Все · N» and one chip per option with its count; a second tap on a chip clears it.
	 * Shared by «Память» — its cloud (by folder) and a folder of words (by language, owner 29.12.2026: «как я фильтрую
	 * быстро и легко по языку?»). The choice is always in sight: a filter is never hidden.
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
	}
	let { options, value = $bindable(null), total, label, icon, all = 'Все' }: Props = $props();
</script>

<div class="chips" role="radiogroup" aria-label={label}>
	<button role="radio" aria-checked={value === null} class:on={value === null} onclick={() => (value = null)}>{all} · {total}</button>
	{#each options as o (o.key)}
		<button role="radio" aria-checked={value === o.key} class:on={value === o.key} onclick={() => (value = value === o.key ? null : o.key)}>
			{#if icon}{@render icon(o.key)}{/if}{o.label} · {o.n}
		</button>
	{/each}
</div>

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
	button.on {
		background: var(--text);
		border-color: var(--text);
		color: var(--bg);
	}
</style>
