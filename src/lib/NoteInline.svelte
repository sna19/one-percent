<script lang="ts">
	import { safeHref, type NoteNode } from './note.js';
	import { isInk, markerOf } from './noteStyle.js';

	/**
	 * The inline part of a note — text with its marks (bold, italic, underline, strike, colour, marker, link) — built
	 * from the note's JSON, never from HTML. Shared by the note view and by one-line looks at a note (an inbox row,
	 * 12.12.2026). `links: false` — inside a button the links are plain text: a tap goes to the button. `breaks` — line
	 * breaks kept (by default only with links; a one-line look puts a space instead).
	 */
	interface Props {
		nodes: NoteNode[] | undefined;
		links?: boolean;
		breaks?: boolean;
	}
	let { nodes, links = true, breaks = links }: Props = $props();

	const has = (n: NoteNode, mark: string) => n.marks?.some((m) => m.type === mark) ?? false;
	const hrefOf = (n: NoteNode) => (links ? safeHref(n.marks?.find((m) => m.type === 'link')?.attrs?.href) : null);
	// colours come from the note as names and are checked here: a note's JSON never becomes a style by itself
	const inkOf = (n: NoteNode) => {
		const c = n.marks?.find((m) => m.type === 'ink')?.attrs?.color;
		return isInk(c) ? c : null;
	};
	const markerVar = (n: NoteNode) => `var(--hl-${markerOf(n.marks?.find((m) => m.type === 'highlight')?.attrs?.color)})`;
</script>

{#each nodes ?? [] as t, i (i)}
	{#if t.type === 'hardBreak'}{#if breaks}<br />{:else}{' '}{/if}{:else if t.type === 'text'}{@render styled(t)}{/if}
{/each}

{#snippet styled(t: NoteNode)}
	{@const href = hrefOf(t)}
	{#if href}<a {href} target="_blank" rel="noopener noreferrer" onclick={(e) => e.stopPropagation()}>{@render marked(t)}</a
		>{:else}{@render marked(t)}{/if}
{/snippet}
{#snippet marked(t: NoteNode)}
	{#if has(t, 'highlight')}<mark style:background={markerVar(t)}>{@render bold(t)}</mark>{:else}{@render bold(t)}{/if}
{/snippet}
{#snippet bold(t: NoteNode)}
	{#if has(t, 'bold')}<strong>{@render italic(t)}</strong>{:else}{@render italic(t)}{/if}
{/snippet}
{#snippet italic(t: NoteNode)}
	{#if has(t, 'italic')}<em>{@render under(t)}</em>{:else}{@render under(t)}{/if}
{/snippet}
{#snippet under(t: NoteNode)}
	{#if has(t, 'underline')}<u>{@render struck(t)}</u>{:else}{@render struck(t)}{/if}
{/snippet}
{#snippet struck(t: NoteNode)}
	{#if has(t, 'strike')}<s>{@render inked(t)}</s>{:else}{@render inked(t)}{/if}
{/snippet}
{#snippet inked(t: NoteNode)}
	{@const c = inkOf(t)}
	{#if c}<span style:color="var(--ink-{c})">{t.text}</span>{:else}{t.text}{/if}
{/snippet}

<style>
	a {
		color: var(--link);
		text-decoration: underline;
		text-underline-offset: 2px;
		word-break: break-word;
	}
	mark {
		background: #f5d76e;
		color: #1d1d1f;
		border-radius: 3px;
		padding: 0 2px;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}
</style>
