<script lang="ts">
	import { onMount } from 'svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import { NAV_ITEMS, nav, type Tab } from './nav.svelte.js';

	/**
	 * Spec 007 A, the standard of the owner's apps (7.12.2026) — the bar at the bottom, under the thumb: the chosen
	 * sections as icons, «⋯ Ещё» always the last. «Ещё» rises as a menu over the bar — the rest as tiles, the open
	 * one lit, the one last opened behind it ringed, and «Настроить панель». A tap elsewhere, Esc or a section closes
	 * it. Each section keeps its stack (#21): the tiles go through the same `onselect` as the bar.
	 */
	interface Props {
		tab: Tab;
		onselect: (t: Tab) => void;
		/** Spec 008: open inbox items, shown on its icon (no red) */
		inboxCount?: number;
	}
	let { tab, onselect, inboxCount = 0 }: Props = $props();

	// #21: hidden only while the keyboard is up (a sheet with a field), as in iOS
	let keyboard = $state(false);
	onMount(() => {
		nav.loadBar();
		try {
			last = localStorage.getItem(LAST) as Tab | null;
		} catch {
			/* private mode */
		}
		const v = window.visualViewport;
		if (!v) return;
		const fit = () => (keyboard = window.innerHeight - v.height > 150);
		v.addEventListener('resize', fit);
		return () => v.removeEventListener('resize', fit);
	});

	const bar = $derived(nav.bar.map((t) => NAV_ITEMS.find((x) => x.tab === t)!).filter(Boolean));
	const rest = $derived(NAV_ITEMS.filter((x) => !nav.bar.includes(x.tab)));
	const inMore = $derived(!nav.bar.includes(tab));
	/** the inbox's count goes with it: on its icon, or on «Ещё» while the inbox is there */
	const moreCount = $derived(nav.bar.includes('inbox') ? 0 : inboxCount);

	let menu = $state(false);
	let pop = $state<HTMLElement | null>(null);
	let last = $state<Tab | null>(null);
	const LAST = 'one-percent-more-last';
	$effect(() => {
		if (!inMore) return;
		last = tab;
		try {
			localStorage.setItem(LAST, tab);
		} catch {
			/* private mode */
		}
	});
	function go(t: Tab) {
		menu = false;
		onselect(t);
	}
	function toggle(e: MouseEvent) {
		menu = !menu;
		// opened from the keyboard: the first tile takes the focus
		if (menu && e.detail === 0) queueMicrotask(() => pop?.querySelector<HTMLElement>('button')?.focus());
	}
</script>

<svelte:window onkeydown={(e) => menu && e.key === 'Escape' && (menu = false)} />

{#snippet badge(t: Tab, n: number)}
	{#if t === 'inbox' && n}<span class="badge" aria-label="неразобранных: {n}">{n}</span>{/if}
{/snippet}

{#if menu}
	<div class="veil" role="presentation" onclick={() => (menu = false)}></div>
	<div class="pop" id="more-menu" role="menu" aria-label="Ещё разделы" bind:this={pop}>
		<div class="tiles">
			{#each rest as m (m.tab)}
				<button role="menuitem" class:on={tab === m.tab} class:recent={last === m.tab && tab !== m.tab} aria-current={tab === m.tab ? 'page' : undefined} onclick={() => go(m.tab)}>
					<span class="ic"><m.icon size={22} strokeWidth={1.9} />{@render badge(m.tab, inboxCount)}</span>
					<span class="lb">{m.label}</span>
				</button>
			{/each}
		</div>
		<a class="setup" role="menuitem" href="/settings/app?from={tab}#nav" onclick={() => (menu = false)}><SlidersHorizontal size={15} /> Настроить панель</a>
	</div>
{/if}
<nav class="tabbar" class:keyboard aria-label="Разделы">
	<div class="row" style:grid-template-columns="repeat({bar.length + 1}, minmax(0, 1fr))">
		{#each bar as t (t.tab)}
			{@const on = tab === t.tab && !menu}
			<button class="tab" class:on aria-current={on ? 'page' : undefined} onclick={() => go(t.tab)}>
				<span class="ic"><t.icon size={24} strokeWidth={on ? 2.3 : 1.8} />{@render badge(t.tab, inboxCount)}</span>
				<span class="lb">{t.label}</span>
			</button>
		{/each}
		<button class="tab" class:on={inMore || menu} aria-label={moreCount ? `Ещё, неразобранных: ${moreCount}` : 'Ещё'} aria-haspopup="menu" aria-expanded={menu} aria-controls="more-menu" onclick={toggle}>
			<span class="ic"><Ellipsis size={24} strokeWidth={inMore || menu ? 2.3 : 1.8} />{#if moreCount}<span class="dot" aria-hidden="true"></span>{/if}</span>
			<span class="lb">Ещё</span>
		</button>
	</div>
</nav>

<style>
	.tabbar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 5;
		padding: 4px 8px env(safe-area-inset-bottom);
		background: color-mix(in oklab, var(--surface) 88%, transparent);
		-webkit-backdrop-filter: blur(14px);
		backdrop-filter: blur(14px);
		border-top: 1px solid var(--line);
	}
	.tabbar.keyboard {
		display: none;
	}
	.row {
		display: grid;
		max-width: 640px;
		margin: 0 auto;
	}
	.ic {
		position: relative;
		display: inline-flex;
	}
	.badge {
		position: absolute;
		top: -4px;
		left: 16px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		box-sizing: border-box;
		border-radius: 9px;
		background: var(--text);
		color: var(--bg);
		font-size: 11px;
		font-weight: 600;
		line-height: 18px;
		text-align: center;
	}
	.dot {
		position: absolute;
		top: 0;
		right: -3px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--text);
	}
	.tab {
		min-width: 0;
		min-height: 50px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font-size: 11px;
		cursor: pointer;
	}
	.tab .lb {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tab.on {
		color: var(--text);
		font-weight: 600;
	}
	.veil {
		position: fixed;
		inset: 0;
		/* over the bar and a screen's floating buttons, under the sheets (20) */
		z-index: 16;
		background: rgb(0 0 0 / 0.18);
		animation: veil 0.16s ease-out;
	}
	.pop {
		position: fixed;
		right: max(8px, env(safe-area-inset-right));
		bottom: calc(env(safe-area-inset-bottom) + 66px);
		z-index: 17;
		box-sizing: border-box;
		width: min(400px, calc(100vw - 16px));
		padding: 8px;
		border: 1px solid var(--line);
		border-radius: 22px;
		background: var(--surface);
		box-shadow: 0 10px 34px rgb(0 0 0 / 0.18);
		transform-origin: 88% 100%;
		animation: rise 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.1);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 2px;
	}
	.tiles button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		min-height: 76px;
		padding: 8px 2px 6px;
		border: none;
		border-radius: 14px;
		background: none;
		color: var(--text);
		font-size: 11.5px;
		line-height: 1.15;
		text-align: center;
		cursor: pointer;
	}
	.tiles button:active {
		background: color-mix(in oklab, var(--text) 8%, transparent);
	}
	.tiles .ic {
		display: grid;
		place-items: center;
		width: 42px;
		height: 42px;
		border-radius: 13px;
		background: color-mix(in oklab, var(--text) 7%, var(--surface));
	}
	.tiles .badge {
		top: -5px;
		left: auto;
		right: -6px;
	}
	/* the open section is lit; the one last opened behind «Ещё» is ringed */
	.tiles button.on .ic {
		background: var(--text);
		color: var(--bg);
	}
	.tiles button.on {
		font-weight: 700;
	}
	.tiles button.recent .ic {
		box-shadow: inset 0 0 0 2px var(--link);
	}
	.tiles .lb {
		overflow-wrap: anywhere;
	}
	.setup {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 40px;
		margin-top: 4px;
		border-top: 1px solid var(--line);
		color: var(--muted);
		font-size: 13px;
		text-decoration: none;
	}
	.tiles button:focus-visible,
	.setup:focus-visible,
	.tab:focus-visible {
		outline: 2px solid var(--link);
		outline-offset: -2px;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.94);
		}
	}
	@keyframes veil {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop,
		.veil {
			animation: none;
		}
	}
</style>
