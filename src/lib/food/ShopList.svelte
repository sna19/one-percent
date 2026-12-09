<script lang="ts">
	import { onMount } from 'svelte';
	import Square from '@lucide/svelte/icons/square';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import X from '@lucide/svelte/icons/x';
	import { isoRuns } from '#lib/food.js';
	import { SHOP } from './mentor.js';

	/**
	 * «Купить»: the doctor's list by shelf, with the Hebrew to find it, and what not to take. A tap ticks a thing off
	 * (kept on the phone until «Снять отметки») — the list works in the shop, offline.
	 */
	const KEY = 'food.shop';
	let got = $state<string[]>([]);
	onMount(() => {
		try {
			got = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		} catch {
			got = [];
		}
	});
	function tick(name: string) {
		got = got.includes(name) ? got.filter((x) => x !== name) : [...got, name];
		localStorage.setItem(KEY, JSON.stringify(got));
	}
	function clear() {
		got = [];
		localStorage.removeItem(KEY);
	}
</script>

<p class="lead">Всё готовится за 10 минут: много калия и клетчатки, мало соли.</p>
{#each SHOP as sec (sec.title)}
	<h4 class:avoid={sec.avoid}>{sec.title}</h4>
	<ul>
		{#each sec.items as i (i.name)}
			{@const on = got.includes(i.name)}
			<li>
				{#if sec.avoid}
					<span class="no" aria-hidden="true"><X size={18} /></span>
					<span class="txt"><b>{i.name}</b> <bdi class="he">{i.he}</bdi>{#if i.why}<small>{isoRuns(i.why)}</small>{/if}</span>
				{:else}
					<button class="row" class:on onclick={() => tick(i.name)} aria-pressed={on}>
						<span class="box" aria-hidden="true">{#if on}<SquareCheck size={20} />{:else}<Square size={20} />{/if}</span>
						<span class="txt"><b>{i.name}</b> <bdi class="he">{i.he}</bdi>{#if i.why}<small>{isoRuns(i.why)}</small>{/if}</span>
					</button>
				{/if}
			</li>
		{/each}
	</ul>
{/each}
{#if got.length}<button class="clear" onclick={clear}>Снять отметки</button>{/if}

<style>
	.lead {
		margin: 4px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	h4 {
		margin: 14px 0 2px;
		font-size: 14px;
	}
	h4.avoid {
		color: #d6453d;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		border-bottom: 1px solid var(--line);
	}
	li:last-child {
		border-bottom: none;
	}
	.row {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		width: 100%;
		min-height: 44px;
		padding: 8px 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.box {
		flex: none;
		color: var(--link);
	}
	.no {
		flex: none;
		padding: 8px 0;
		color: #d6453d;
	}
	.txt {
		display: grid;
		gap: 1px;
		padding: 8px 0;
		font-size: 14px;
	}
	.row .txt {
		padding: 0;
	}
	.on .txt {
		color: var(--muted);
		text-decoration: line-through;
	}
	.he {
		justify-self: start;
		font-size: 13px;
		color: var(--muted);
	}
	small {
		font-size: 12px;
		color: var(--muted);
	}
	.clear {
		min-height: 40px;
		margin-top: 8px;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
</style>
