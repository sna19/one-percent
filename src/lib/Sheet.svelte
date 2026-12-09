<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';

	/**
	 * A bottom sheet: the backdrop closes it, «Готово» (or the given word) closes it, an optional «‹» goes a step back
	 * inside it. Esc closes it on a desk. One shell for the new sheets (the «Питание» screens first); the older sheets
	 * keep theirs until they are touched.
	 */
	interface Props {
		title: string;
		onclose: () => void;
		/** a step back inside the sheet (from the amount to the list) */
		onback?: () => void;
		done?: string;
		/** tall: the sheet takes most of the screen at once (a search that fills as you type should not jump) */
		tall?: boolean;
		children: Snippet;
	}
	let { title, onclose, onback, done = 'Готово', tall = false, children }: Props = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="backdrop" role="presentation" onclick={onclose}></div>
<div class="sheet" class:tall role="dialog" aria-modal="true" aria-label={title}>
	<header>
		{#if onback}
			<button class="back" onclick={onback} aria-label="Назад"><ChevronLeft size={22} /></button>
		{/if}
		<span class="st">{title}</span>
		<button class="done" onclick={onclose}>{done}</button>
	</header>
	<div class="sbody">
		{@render children()}
	</div>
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
		max-height: 88vh;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 6px 16px calc(env(safe-area-inset-bottom) + 12px);
		background: var(--surface);
		border-radius: 16px 16px 0 0;
		box-shadow: 0 -10px 30px rgb(0 0 0 / 0.2);
	}
	.sheet.tall {
		height: 88vh;
	}
	header {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 44px;
	}
	.st {
		flex: 1;
		min-width: 0;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.back {
		display: grid;
		place-items: center;
		width: 36px;
		height: 44px;
		margin-left: -8px;
		border: none;
		background: none;
		color: var(--text);
		cursor: pointer;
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
	.sbody {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
</style>
