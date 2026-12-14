<script lang="ts">
	import RedLines from '#lib/food/RedLines.svelte';
	import { fmt } from '#lib/food.js';
	import { dishLines, type SwapOption } from '#lib/plan.js';

	/**
	 * Dishes to choose from (Spec 015): «Заменить» of the day and a meal of «Неделя» — the name with a quiet ⛔, the
	 * calories against the planned dish, protein, the foods. One tap chooses.
	 */
	interface Props {
		options: SwapOption[];
		busy?: boolean;
		onpick: (o: SwapOption) => void;
	}
	let { options, busy = false, onpick }: Props = $props();

	const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '±0');
</script>

<ul class="opts">
	{#each options as o (o.dish.code)}
		<li>
			<button class="opt" disabled={busy} onclick={() => onpick(o)}>
				<span class="oname">{o.dish.name}<RedLines lines={dishLines(o.dish)} compact /></span>
				<span class="muted small num">{fmt(o.dish.n.kcal ?? 0)} ккал ({signed(o.diff)}) · {fmt(o.dish.n.p ?? 0)} г белка</span>
				<span class="muted small">{o.dish.items.map((i) => i.name).join(', ')}</span>
			</button>
		</li>
	{/each}
</ul>

<style>
	.opts {
		list-style: none;
		margin: 8px 0;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	.opt {
		display: grid;
		gap: 2px;
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.oname {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
</style>
