<script lang="ts">
	import type { NoteDoc, NoteNode } from './note.js';
	import NoteInline from './NoteInline.svelte';

	/**
	 * Spec 006 — a day note shown on the Today card: read-only, formatting kept, built from the
	 * note's JSON (never from HTML). Checklist boxes tick with one tap; a tap on the text opens the editor.
	 */
	interface Props {
		doc: NoteDoc;
		onToggle?: (index: number) => void;
		onOpen?: () => void;
		/** boxes cannot be ticked (a day that has not come yet) */
		readonly?: boolean;
		/** task 13: a look at the note on a collapsed card — nothing to tap but links; taps go to the card */
		preview?: boolean;
		/** false — links as plain text, for a look inside a button (a «Память» row or cloud card) */
		links?: boolean;
	}
	let { doc, onToggle, onOpen, readonly = false, preview = false, links = true }: Props = $props();

	// document-order index of each checklist item, for onToggle
	const taskIndex = $derived.by(() => {
		const map = new Map<NoteNode, number>();
		let i = 0;
		const walk = (n: NoteNode) => {
			if (n.type === 'taskItem') map.set(n, i++);
			n.content?.forEach(walk);
		};
		walk(doc);
		return map;
	});

</script>

<!-- the text area opens the editor; boxes stop the tap from reaching it -->
{#if preview}
	<div class="note-view preview">
		{#each doc.content ?? [] as n, i (i)}
			{@render block(n)}
		{/each}
	</div>
{:else}
	<div class="note-view" role="button" tabindex="0" onclick={() => onOpen?.()} onkeydown={(e) => e.key === 'Enter' && onOpen?.()}>
		{#each doc.content ?? [] as n, i (i)}
			{@render block(n)}
		{/each}
	</div>
{/if}

{#snippet block(n: NoteNode)}
	{#if n.type === 'paragraph'}
		<p><NoteInline nodes={n.content} {links} breaks /></p>
	{:else if n.type === 'heading'}
		<!-- 2.1.2027: three sizes of heading; level 3 is the old one, the smallest -->
		{@const lv = Number(n.attrs?.level) === 1 ? 1 : Number(n.attrs?.level) === 2 ? 2 : 3}
		<svelte:element this={`h${lv}`}><NoteInline nodes={n.content} {links} breaks /></svelte:element>
	{:else if n.type === 'orderedList'}
		<ol start={Number(n.attrs?.start) || 1}>
			{#each n.content ?? [] as li, i (i)}
				<li>{#each li.content ?? [] as c, j (j)}{@render block(c)}{/each}</li>
			{/each}
		</ol>
	{:else if n.type === 'bulletList'}
		<ul>
			{#each n.content ?? [] as li, i (i)}
				<li>{#each li.content ?? [] as c, j (j)}{@render block(c)}{/each}</li>
			{/each}
		</ul>
	{:else if n.type === 'taskList'}
		<ul class="tasks">
			{#each n.content ?? [] as li, i (i)}
				{@const done = !!li.attrs?.checked}
				<li class:done>
					{#if preview}
						<span class="tick" class:on={done} aria-hidden="true"
							>{#if done}<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.6 3.4" /></svg>{/if}</span
						>
					{:else}
					<button
						class="tick"
						class:on={done}
						role="checkbox"
						aria-checked={done}
						disabled={readonly}
						aria-label="{done ? 'Сделано' : 'Не сделано'}: {(li.content ?? [])
							.map((c) => (c.content ?? []).map((t) => t.text ?? '').join(''))
							.join(' ')}"
						onclick={(e) => {
							e.stopPropagation();
							onToggle?.(taskIndex.get(li) ?? -1);
						}}
					>{#if done}<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.6 3.4" /></svg>{/if}</button>
					{/if}
					<div>{#each li.content ?? [] as c, j (j)}{@render block(c)}{/each}</div>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<style>
	.note-view {
		font-size: 14px;
		line-height: 1.4;
		cursor: pointer;
		outline: none;
	}
	.note-view p {
		margin: 3px 0;
		min-height: 1em;
	}
	ul,
	ol {
		margin: 3px 0;
		padding-left: 18px;
	}
	ol {
		padding-left: 22px;
	}
	h1,
	h2,
	h3 {
		margin: 6px 0 2px;
		line-height: 1.3;
	}
	h1 {
		font-size: 1.5em;
	}
	h2 {
		font-size: 1.25em;
	}
	h3 {
		font-size: 1.05em;
	}
	.preview h1,
	.preview h2,
	.preview h3 {
		margin: 0;
	}
	ul.tasks {
		list-style: none;
		padding-left: 0;
	}
	.tasks li {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
	.tasks li > div {
		flex: 1;
		min-width: 0;
	}
	.tasks li.done > div {
		text-decoration: line-through;
		opacity: 0.7;
	}
	.tick {
		flex: none;
		width: 22px;
		height: 22px;
		margin-top: 1px;
		padding: 0;
		border-radius: 6px;
		border: 2px solid currentColor;
		background: none;
		color: inherit;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		/* a bigger touch target than the box itself */
		position: relative;
	}
	.tick::before {
		content: '';
		position: absolute;
		inset: -10px;
	}
	.preview {
		cursor: inherit;
	}
	.preview .tick {
		width: 16px;
		height: 16px;
		margin-top: 1px;
		border-width: 1.5px;
		border-radius: 4px;
		cursor: inherit;
	}
	.preview .tick::before {
		content: none;
	}
	.preview .tick svg {
		width: 11px;
		height: 11px;
	}
	.preview p {
		margin: 0;
	}
	.tick:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.tick svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
