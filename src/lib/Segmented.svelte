<script lang="ts" generics="T extends string">
	/**
	 * One choice of a few, in one segmented row — the same control everywhere a form picks one of a short list (the
	 * meal of an entry, the language of a word). `optional` — a second tap on the chosen one clears it.
	 */
	interface Props {
		value: T | null;
		options: readonly { key: T; label: string }[];
		label: string;
		optional?: boolean;
	}
	let { value = $bindable(), options, label, optional = false }: Props = $props();
</script>

<div class="seg" role="radiogroup" aria-label={label}>
	{#each options as o (o.key)}
		<button type="button" role="radio" aria-checked={value === o.key} class:on={value === o.key} onclick={() => (value = optional && value === o.key ? null : o.key)}>{o.label}</button>
	{/each}
</div>

<style>
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--seg-bg, var(--bg));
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
