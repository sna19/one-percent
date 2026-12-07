<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import { SKINS, type SkinSetting } from './skins.js';

	/** «Вид навыков»: the views with a small picture of each; the choice is kept on the server (one for every device). */
	interface Props {
		value: SkinSetting;
		onpick: (v: SkinSetting) => void;
		onclose: () => void;
	}
	let { value, onpick, onclose }: Props = $props();
</script>

{#snippet pic(v: SkinSetting)}
	<svg viewBox="0 0 64 44" aria-hidden="true">
		{#if v === 'garden'}
			<rect width="64" height="44" rx="8" fill="#e3eef9" />
			<ellipse cx="18" cy="38" rx="10" ry="3" fill="#8a6a4b" />
			<path d="M18 37V24" stroke="#3f9b4f" stroke-width="2" />
			<path d="M18 31c-4 0-6-3-6-4 3 0 6 2 6 4z" fill="#3f9b4f" />
			{#each [0, 72, 144, 216, 288] as a (a)}<ellipse cx="18" cy="17" rx="3" ry="4.5" fill="#e87ba4" transform="rotate({a} 18 21)" />{/each}
			<circle cx="18" cy="21" r="2.6" fill="#f2c14e" />
			<ellipse cx="46" cy="38" rx="10" ry="3" fill="#8a6a4b" />
			<path d="M46 37v-7" stroke="#3f9b4f" stroke-width="2" />
			<path d="M46 33c4 0 6-3 6-4-3 0-6 2-6 4z" fill="#3f9b4f" />
		{:else if v === 'rings'}
			<rect width="64" height="44" rx="8" fill="var(--bg)" />
			<circle cx="20" cy="22" r="11" fill="none" stroke="#2a78d633" stroke-width="5" />
			<circle cx="20" cy="22" r="11" fill="none" stroke="#2a78d6" stroke-width="5" stroke-dasharray="69" stroke-dashoffset="0" stroke-linecap="round" />
			<circle cx="44" cy="22" r="11" fill="none" stroke="#1baf7a33" stroke-width="5" />
			<circle cx="44" cy="22" r="11" fill="none" stroke="#1baf7a" stroke-width="5" stroke-dasharray="69" stroke-dashoffset="34.5" stroke-linecap="round" transform="rotate(-90 44 22)" />
		{:else if v === 'sky'}
			<rect width="64" height="44" rx="8" fill="#141a40" />
			<polyline points="14,30 30,14 50,24" fill="none" stroke="#ffffff66" stroke-dasharray="2 2" />
			{#each [[14, 30], [30, 14], [50, 24]] as [x, y] (x)}<path d="M{x} {y - 6}l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z" fill="#fff" />{/each}
			<circle cx="44" cy="36" r="1.4" fill="#ffffff88" />
			<circle cx="8" cy="10" r="0.8" fill="#ffffffaa" />
		{:else if v === 'strip'}
			<rect width="64" height="44" rx="8" fill="var(--bg)" />
			{#each [12, 24, 36] as y, r (y)}
				{#each [0, 1, 2, 3, 4, 5, 6] as i (i)}
					<circle cx={9 + i * 7.6} cy={y} r="2.6" fill={(i + r) % 3 ? '#2a78d6' : 'none'} stroke="#2a78d6" stroke-width="1" />
				{/each}
			{/each}
		{:else if v === 'zones'}
			<rect width="64" height="44" rx="8" fill="var(--bg)" />
			{#each [8, 24] as y (y)}
				<rect x="6" {y} width="52" height="13" rx="3" fill="var(--surface)" />
				<rect x="6" {y} width="3" height="13" fill="#eb6834" />
				<rect x="13" y={y + 3} width="7" height="7" rx="2" fill="none" stroke="var(--muted)" />
				<rect x="23" y={y + 5} width="24" height="3" rx="1.5" fill="var(--muted)" />
			{/each}
		{:else if v === 'classic'}
			<rect width="64" height="44" rx="8" fill="var(--bg)" />
			{#each [9, 20, 31] as y (y)}
				<rect x="8" {y} width="6" height="6" rx="1.5" fill="none" stroke="var(--muted)" />
				<rect x="18" y={y + 1.5} width="34" height="3" rx="1.5" fill="var(--muted)" />
			{/each}
		{:else}
			<rect width="64" height="44" rx="8" fill="var(--bg)" />
			<circle cx="16" cy="22" r="6" fill="none" stroke="#2a78d6" stroke-width="3" />
			<path d="M32 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#eda100" />
			<path d="M48 28v-8" stroke="#3f9b4f" stroke-width="2" />
			<circle cx="48" cy="17" r="3.5" fill="#e87ba4" />
		{/if}
	</svg>
{/snippet}

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-label="Вид навыков">
	<header><span class="st">Вид навыков</span><button class="done" onclick={onclose}>Готово</button></header>
	<ul role="radiogroup" aria-label="Вид навыков">
		{#each SKINS as s (s.value)}
			<li>
				<button role="radio" aria-checked={value === s.value} class:on={value === s.value} onclick={() => onpick(s.value)}>
					{@render pic(s.value)}
					<span class="tx"><b>{s.label}</b><small>{s.hint}</small></span>
					{#if value === s.value}<Check size={18} />{/if}
				</button>
			</li>
		{/each}
	</ul>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		background: rgb(0 0 0 / 0.35);
	}
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 21;
		max-width: 560px;
		max-height: 86vh;
		margin: 0 auto;
		overflow-y: auto;
		padding: 8px 16px calc(env(safe-area-inset-bottom) + 12px);
		background: var(--surface);
		border-radius: 16px 16px 0 0;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
	}
	.st {
		font-weight: 700;
	}
	.done {
		min-height: 44px;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	ul {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li button {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 56px;
		padding: 6px 10px 6px 6px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: none;
		color: var(--text);
		text-align: left;
		cursor: pointer;
	}
	li button.on {
		border-color: var(--text);
		box-shadow: inset 0 0 0 1px var(--text);
	}
	svg {
		flex: none;
		width: 64px;
		height: 44px;
	}
	.tx {
		flex: 1;
		display: grid;
		gap: 1px;
	}
	small {
		font-size: 12px;
		color: var(--muted);
	}
</style>
