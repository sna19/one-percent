<script lang="ts">
	import { onMount } from 'svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import GoalImage from '../GoalImage.svelte';
	import NoteView from '../NoteView.svelte';
	import NoteInline from '../NoteInline.svelte';
	import { colorOf } from '../palette.js';
	import { tapper } from '../taps.js';
	import { appNum } from '../appSettings.svelte.js';
	import { LANGS } from '../memory.js';
	import { firstBlockDoc, firstTextBlock, restAfterFirst } from '../note.js';
	import { ageDays, docToPlain, wordOf, type InboxFolderView, type InboxItemView } from '../inbox.js';

	/**
	 * 2.1.2027 (owner): «Вообще зафиксирую: единая функциональность везде. Виджет вместо дублирования». One record of
	 * «Входящие» or «Память», the same in the feed and in the tree:
	 * — one tap unfolds it whole and folds it back, two taps open its sheet (change, move, delete), ⋯ opens it at once;
	 * — folded: in the tree to its first paragraph (a heading of one line — one line; a paragraph — the paragraph), in
	 *   the feed a long one to a look at its beginning with «Продолжить»;
	 * — a word (a folder of words) is a compact row: the word, the language and the date under it; a tap shows the
	 *   meaning (owner: «просмотр слов очень крутой был… для слов пусть показывает так»);
	 * — the paperclip pins it on top of the feed;
	 * — a finger swipes it right into a folder, left to delete; a mouse drags it onto a folder.
	 */
	interface Props {
		item: InboxItemView;
		folder: InboxFolderView | null;
		/** the folder's name on the card (when the list is of several folders) */
		chip?: boolean;
		/** when, as the list says it: a time under a day's heading, or a day */
		time: string;
		now: Date;
		/** the tree: folded to the first paragraph */
		brief?: boolean;
		onOpen: (i: InboxItemView) => void;
		onPin: (i: InboxItemView, on: boolean) => void;
		onDelete?: (i: InboxItemView) => void;
		onToss?: (i: InboxItemView) => void;
		onDragStart?: (e: DragEvent, i: InboxItemView) => void;
		onDragEnd?: () => void;
	}
	let { item, folder, chip = false, time, now, brief = false, onOpen, onPin, onDelete, onToss, onDragStart, onDragEnd }: Props = $props();

	const LANG_LABEL = Object.fromEntries(LANGS.map((l) => [l.key, l.label])) as Record<string, string>;
	const word = $derived(folder?.kind === 'words');
	const oldWord = $derived(wordOf(item));
	const plain = $derived(docToPlain(item.text));
	const lines = $derived(plain.split('\n').filter((l) => l.trim()).length);
	const long = $derived(plain.length > 450 || lines > 8);
	/** something past the first paragraph */
	const more = $derived(lines > 1);
	const age = $derived(ageDays(item.createdAt, now));
	const stale = $derived(age >= appNum('stale_days') ? Math.floor(age / 7) : 0);
	const pinned = $derived(!!item.pinnedAt);

	type Shape = 'full' | 'para' | 'look';
	const start = $derived<Shape>(word || brief ? (more || oldWord ? 'para' : 'full') : long ? 'look' : 'full');
	let shape = $state<Shape | null>(null);
	const now_ = $derived(shape ?? start);
	/** folded back to how it started; one that started whole folds to its first paragraph */
	const folded = $derived<Shape>(start === 'full' ? 'para' : start);
	const tap = tapper();
	function onTap() {
		tap(
			item.clientId,
			() => (shape = now_ === 'full' ? folded : 'full'),
			() => onOpen(item)
		);
	}

	// a finger: swipe right → into a folder, left → delete; a mouse drags onto a folder instead
	let mouse = $state(false);
	onMount(() => (mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches));
	let swipe = $state<{ x0: number; y0: number; dx: number; locked: boolean } | null>(null);
	let swiped = false;
	const canSwipe = $derived(!!(onDelete || onToss));
	function down(e: PointerEvent) {
		if (!canSwipe || (e.pointerType === 'mouse' && mouse)) return;
		if ((e.target as HTMLElement).closest('button, a')) return;
		swipe = { x0: e.clientX, y0: e.clientY, dx: 0, locked: false };
		swiped = false;
	}
	function move(e: PointerEvent) {
		if (!swipe) return;
		const dx = e.clientX - swipe.x0;
		const dy = e.clientY - swipe.y0;
		if (!swipe.locked) {
			if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return (swipe = null);
			if (Math.abs(dx) > 10) {
				swipe.locked = true;
				(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			}
		}
		if (swipe.locked) swipe.dx = dx;
	}
	function up() {
		if (!swipe) return;
		const dx = swipe.dx;
		swiped = swipe.locked;
		swipe = null;
		if (dx < -90 && onDelete) onDelete(item);
		else if (dx > 90 && onToss) onToss(item);
	}
	function bodyTap() {
		if (swiped) return (swiped = false);
		onTap();
	}
	const dx = $derived(swipe?.dx ?? 0);
	const c = $derived(colorOf(folder?.color ?? 'slate'));
	const first = $derived(firstTextBlock(item.text));
</script>

{#snippet pin()}
	<button
		class="tool clip"
		class:on={pinned}
		aria-label={pinned ? 'Открепить' : 'Закрепить наверху'}
		aria-pressed={pinned}
		title={pinned ? 'Открепить' : 'Закрепить наверху'}
		onclick={() => onPin(item, !pinned)}><Paperclip size={16} /></button
	>
{/snippet}

{#snippet marks()}
	{#if item.showOn === 'pressure'}<span class="press" title="Показывается в «Давлении»" aria-label="Показывается в «Давлении»"><HeartPulse size={12} /></span>{/if}
	{#if item.pending}<span>· не отправлено</span>{/if}
	{#if stale}<span class="stale">{stale} нед</span>{/if}
{/snippet}

<div class="slot">
	{#if dx}
		<span class="under left" class:shown={dx > 0}>В папку…</span>
		<span class="under right" class:shown={dx < 0}>Удалить</span>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="card"
		class:word
		class:pinned
		style="transform: translateX({dx}px);--c-light:{c.light};--c-dark:{c.dark}"
		draggable={mouse && item.id !== null && !!onDragStart}
		ondragstart={(e) => onDragStart?.(e, item)}
		ondragend={() => onDragEnd?.()}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={() => (swipe = null)}
	>
		{#if word}
			<!-- the word, the meaning on a tap; the language and the date under it -->
			<div class="wrow">
				<div
					class="wbody"
					role="button"
					tabindex="0"
					aria-expanded={now_ === 'full'}
					aria-label="{oldWord ?? docToPlain(first ? { type: 'doc', content: [first] } : item.text)}: нажатие — смысл, два — изменить"
					onclick={bodyTap}
					onkeydown={(e) => e.key === 'Enter' && onTap()}
				>
					<span class="wline" dir="auto">{#if oldWord}{oldWord}{:else if first}<NoteInline nodes={first.content} links={false} />{/if}</span>
					{#if now_ === 'full'}
						{@const rest = oldWord ? item.text : restAfterFirst(item.text)}
						{#if rest}<div class="meaning"><NoteView doc={rest} preview /></div>{/if}
					{/if}
					<span class="meta"
						>{#if chip && folder}{folder.name}{' · '}{/if}{#if item.lang}{LANG_LABEL[item.lang]}{' · '}{/if}{time}{@render marks()}</span
					>
				</div>
				{@render pin()}
			</div>
		{:else}
			<header>
				{#if chip && folder}<span class="chip"><GoalImage kind={folder.imageKind} value={folder.imageValue} color={folder.color} title={folder.name} size={14} soft />{folder.name}</span>{/if}
				<span class="when">{#if item.lang}{LANG_LABEL[item.lang]}{' · '}{/if}{time}</span>
				{@render marks()}
				<span class="grow"></span>
				{@render pin()}
				<button class="tool" aria-label="Открыть запись" title="Открыть: изменить, в папку, удалить" onclick={() => onOpen(item)}><Ellipsis size={18} /></button>
			</header>
			<div
				class="body {now_}"
				role="button"
				tabindex="0"
				aria-expanded={now_ === 'full'}
				aria-label="{now_ === 'full' ? 'Свернуть' : 'Развернуть'}; два нажатия — изменить"
				onclick={bodyTap}
				onkeydown={(e) => e.key === 'Enter' && onTap()}
			>
				{#if oldWord}<p class="oldword" dir="auto">{oldWord}</p>{/if}
				<NoteView doc={now_ === 'para' ? (firstBlockDoc(item.text) ?? item.text) : item.text} preview />
				{#if now_ === 'para' && more}<span class="dots" aria-hidden="true">…</span>{/if}
			</div>
			{#if long && now_ !== 'para'}
				<button class="cont" aria-expanded={now_ === 'full'} onclick={() => (shape = now_ === 'full' ? 'look' : 'full')}>{now_ === 'full' ? 'Свернуть' : 'Продолжить'}</button>
			{/if}
		{/if}
	</div>
</div>

<style>
	.slot {
		position: relative;
		border-radius: 16px;
		overflow: hidden;
	}
	.under {
		position: absolute;
		top: 0;
		bottom: 0;
		display: none;
		align-items: center;
		padding: 0 16px;
		font-size: 14px;
		color: var(--muted);
	}
	.under.shown {
		display: flex;
	}
	.under.left {
		left: 0;
	}
	.under.right {
		right: 0;
	}
	.card {
		--c: var(--c-light);
		position: relative;
		padding: 6px 16px 14px;
		border-radius: 16px;
		background: var(--surface);
		box-shadow: inset 4px 0 0 var(--c);
		touch-action: pan-y;
	}
	@media (prefers-color-scheme: dark) {
		.card {
			--c: var(--c-dark);
		}
	}
	header {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		color: var(--muted);
		font-size: 12px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		flex: none;
	}
	.grow {
		flex: 1;
	}
	.tool {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 32px;
		border: none;
		border-radius: 10px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	header .tool:last-child {
		margin-right: -8px;
	}
	/* the paperclip: faint until pinned */
	.clip {
		opacity: 0.55;
	}
	.clip.on {
		opacity: 1;
		color: var(--text);
	}
	.press {
		display: inline-flex;
		color: var(--link);
	}
	.stale {
		padding: 0 6px;
		border: 1px solid var(--line);
		border-radius: 999px;
	}
	.body {
		font-size: 16px;
		line-height: 1.5;
		cursor: pointer;
		/* two quick taps are ours, not the browser's zoom */
		touch-action: manipulation;
	}
	.body :global(.note-view) {
		font-size: inherit;
		line-height: inherit;
	}
	.body :global(.note-view p + p) {
		margin-top: 6px;
	}
	/* a long record in the feed: about eight lines, fading out over the card */
	.body.look {
		max-height: 12em;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
		mask-image: linear-gradient(to bottom, #000 70%, transparent);
	}
	.dots {
		color: var(--muted);
	}
	.oldword {
		margin: 0 0 2px;
		font-size: 18px;
		font-weight: 700;
		unicode-bidi: plaintext;
	}
	.cont {
		margin-top: 6px;
		padding: 6px 0;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
	}
	/* a word: the compact row of «Слова» — the word big, the language and the date under it */
	.card.word {
		padding: 10px 8px 10px 16px;
		box-shadow: none;
	}
	.wrow {
		display: flex;
		align-items: flex-start;
		gap: 4px;
	}
	.wbody {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		cursor: pointer;
		touch-action: manipulation;
	}
	.wline {
		font-size: 17px;
		font-weight: 600;
		overflow-wrap: anywhere;
		text-align: start;
		unicode-bidi: plaintext;
	}
	.meaning {
		margin: 2px 0 4px;
		font-size: 16px;
		line-height: 1.45;
	}
	.meaning :global(.note-view p + p) {
		margin-top: 4px;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 6px;
		color: var(--muted);
		font-size: 12px;
	}
	.wrow .clip {
		margin-top: -4px;
	}
	.wrow .clip:not(.on) {
		opacity: 0.3;
	}
</style>
