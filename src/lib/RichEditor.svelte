<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { slide } from 'svelte/transition';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Highlight from '@tiptap/extension-highlight';
	import { TaskItem, TaskList } from '@tiptap/extension-list';
	import LinkIcon from '@lucide/svelte/icons/link';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import RemoveFormatting from '@lucide/svelte/icons/remove-formatting';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import Baseline from '@lucide/svelte/icons/baseline';
	import Highlighter from '@lucide/svelte/icons/highlighter';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Redo2 from '@lucide/svelte/icons/redo-2';
	import { palette } from './palette.js';
	import { Ink, INKS, MARKERS, MARKER_NAMES, markerOf, markerValue, type MarkerKey } from './noteStyle.js';
	import { safeHref, type NoteDoc } from './note.js';

	/**
	 * The note editor (Spec 005, task 11), shared by every place that edits formatted text: the practice note,
	 * the day note, a goal's «Зачем» and a milestone's «Критерий» (#23), an inbox item's «Подробно». B / I / U / S,
	 * a heading, the text's colour and a marker of five colours, list, numbered list, checklist, link, «clear»
	 * (30.11.2026). Saves itself shortly after typing and on `flush()`. `grow`: the field grows with the text up to a
	 * reasonable height, then scrolls; ⤢ opens it on the whole screen, «Готово» brings it back.
	 * `fold` (12.12.2026, the inbox): the toolbar is folded away, a small hook on the field's top edge shows it and
	 * hides it again — it never opens by itself.
	 * 2.1.2027 (owner): «Редактор нужно расширить: открыть на весь экран, undo/redo, а также размер шрифта (headers)».
	 * ↶ ↷ and ⤢ keep to the right end of the toolbar, in sight even when the row scrolls sideways; «Aa» opens the sizes:
	 * plain text and three headings.
	 */
	interface Props {
		doc: NoteDoc | null;
		onChange?: (doc: NoteDoc | null) => void;
		/** accessible name of the field, also the title of the full-screen view */
		label?: string;
		placeholder?: string;
		/** inline field that grows with the text (screens); otherwise it fills its sheet */
		grow?: boolean;
		/** the toolbar folded behind a hook on the field's top edge */
		fold?: boolean;
		/** a field of two lines (quick writing) that grows with the text */
		compact?: boolean;
		/** the first paragraph looks like a title (an inbox item: the thought, then its details) */
		titled?: boolean;
		/** ⌘/Ctrl + Enter */
		onSubmit?: () => void;
		/** the field has no text (bindable) */
		empty?: boolean;
	}
	let {
		doc,
		onChange,
		label = 'Заметка',
		placeholder = '',
		grow = false,
		fold = false,
		compact = false,
		titled = false,
		onSubmit,
		empty = $bindable(true)
	}: Props = $props();

	let host: HTMLDivElement;
	let editor: Editor | undefined;
	let tick = $state(0); // re-read active marks after each change
	let dirty = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let full = $state(false);
	/** the folded toolbar is shown */
	let unfolded = $state(false);
	const bar = $derived(!fold || unfolded || full);
	/*
	 * 2.1.2027 (owner): «когда пытаюсь редактировать клавиатурой в полный экран — панель редактора исчезает». On the
	 * iPhone the keyboard shrinks the visible part and the page scrolls under it, taking a fixed top edge out of sight.
	 * On the whole screen the editor follows what is visible: its top and height are the visual viewport's, the toolbar
	 * stays above the keyboard and the text shrinks.
	 */
	let seen = $state<{ top: number; h: number } | null>(null);
	$effect(() => {
		const v = typeof window !== 'undefined' ? window.visualViewport : null;
		if (!full || !v) {
			seen = null;
			return;
		}
		const update = () => (seen = { top: v.offsetTop, h: v.height });
		update();
		v.addEventListener('resize', update);
		v.addEventListener('scroll', update);
		return () => {
			v.removeEventListener('resize', update);
			v.removeEventListener('scroll', update);
		};
	});

	function save() {
		clearTimeout(timer);
		if (!editor || !dirty) return;
		dirty = false;
		onChange?.(editor.isEmpty ? null : (editor.getJSON() as NoteDoc));
	}
	/** the text as it is now, and the field emptied for the next one (quick writing) */
	export function take(): NoteDoc | null {
		if (!editor) return null;
		clearTimeout(timer);
		dirty = false;
		const d = editor.isEmpty ? null : (editor.getJSON() as NoteDoc);
		editor.commands.clearContent(false);
		swatches = null;
		return d;
	}
	/** save now (closing a sheet, switching notes) */
	export function flush() {
		save();
	}

	onMount(() => {
		editor = new Editor({
			element: host,
			extensions: [
				StarterKit.configure({
					heading: { levels: [1, 2, 3] },
					code: false,
					codeBlock: false,
					blockquote: false,
					horizontalRule: false,
					// task 11: links — typed or pasted addresses become links; a tap in the editor does not open them
					link: {
						openOnClick: false,
						autolink: true,
						linkOnPaste: true,
						defaultProtocol: 'https',
						protocols: ['mailto'],
						isAllowedUri: (url) => !!safeHref(url),
						HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer', class: null }
					}
				}),
				Highlight.configure({ multicolor: true }),
				Ink,
				TaskList,
				TaskItem.configure({
					nested: true,
					a11y: {
						checkboxLabel: (node, checked) =>
							`${checked ? 'Сделано' : 'Не сделано'}: ${node.textContent || 'пункт'}`
					}
				})
			],
			content: doc ?? '',
			editorProps: {
				attributes: { 'aria-label': label, class: 'note-editor' },
				handleKeyDown: (_view, e) => {
					if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || !onSubmit) return false;
					e.preventDefault();
					onSubmit();
					return true;
				}
			},
			onUpdate: () => {
				dirty = true;
				clearTimeout(timer);
				timer = setTimeout(save, 700);
			},
			onTransaction: () => {
				tick++;
				empty = !!editor?.isEmpty;
			}
		});
		empty = editor.isEmpty;
	});

	onDestroy(() => {
		save();
		editor?.destroy();
	});

	const tools = [
		{ name: 'bold', label: 'Жирный', icon: 'B', run: (e: Editor) => e.chain().focus().toggleBold().run() },
		{ name: 'italic', label: 'Курсив', icon: 'I', run: (e: Editor) => e.chain().focus().toggleItalic().run() },
		{ name: 'underline', label: 'Подчёркнутый', icon: 'U', run: (e: Editor) => e.chain().focus().toggleUnderline().run() },
		{ name: 'strike', label: 'Зачёркнутый', icon: 'S', run: (e: Editor) => e.chain().focus().toggleStrike().run() }
	];
	/** the sizes, small to big: plain text, then the headings (level 3 is the old «H», the smallest) */
	type Level = 1 | 2 | 3;
	const SIZES: { level: Level | null; label: string; px: number }[] = [
		{ level: null, label: 'Обычный текст', px: 14 },
		{ level: 3, label: 'Заголовок мелкий', px: 17 },
		{ level: 2, label: 'Заголовок средний', px: 20 },
		{ level: 1, label: 'Заголовок крупный', px: 24 }
	];
	const levelNow = $derived.by((): Level | null => {
		void tick;
		for (const l of [1, 2, 3] as const) if (editor?.isActive('heading', { level: l })) return l;
		return null;
	});
	function size(level: Level | null) {
		if (!editor) return;
		if (level) editor.chain().focus().setHeading({ level }).run();
		else editor.chain().focus().setParagraph().run();
		swatches = null;
	}
	const canUndo = $derived.by(() => {
		void tick;
		return !!editor?.can().undo();
	});
	const canRedo = $derived.by(() => {
		void tick;
		return !!editor?.can().redo();
	});
	const lists = [
		{ name: 'bulletList', label: 'Список', icon: '•', run: (e: Editor) => e.chain().focus().toggleBulletList().run() },
		{ name: 'taskList', label: 'Чеклист', icon: '☑', run: (e: Editor) => e.chain().focus().toggleTaskList().run() }
	];
	/** which row of colours is open under the toolbar */
	let swatches = $state<'ink' | 'marker' | 'size' | null>(null);
	const inkNow = $derived.by(() => {
		void tick;
		return (editor?.getAttributes('ink').color as string | undefined) ?? null;
	});
	const markerNow = $derived.by(() => {
		void tick;
		return editor?.isActive('highlight') ? markerOf(editor.getAttributes('highlight').color) : null;
	});
	function ink(color: string | null) {
		if (!editor) return;
		if (color) editor.chain().focus().setMark('ink', { color }).run();
		else editor.chain().focus().unsetMark('ink').run();
		swatches = null;
	}
	function marker(k: MarkerKey | null) {
		if (!editor) return;
		if (!k) editor.chain().focus().unsetHighlight().run();
		else if (k === 'yellow') editor.chain().focus().setHighlight().run();
		else editor.chain().focus().setHighlight({ color: markerValue(k) }).run();
		swatches = null;
	}
	/** «Т×»: the selection back to plain text — marks off, a heading or a list back to paragraphs */
	function clear() {
		editor?.chain().focus().unsetAllMarks().clearNodes().run();
	}
	export function focus() {
		editor?.commands.focus('end');
	}
	const isActive = (name: string) => {
		void tick;
		return editor?.isActive(name) ?? false;
	};

	// ── task 11: links ──────────────────────────────────────────────
	interface LinkForm {
		/** a link is being changed (not created) */
		edit: boolean;
		/** text was selected: it becomes the name, only the address is asked */
		fromSelection: boolean;
		from: number;
		to: number;
		text: string;
		href: string;
		error?: string;
	}
	let linkForm = $state<LinkForm | null>(null);

	/** the link under the cursor (tap on a link in the editor), for the small panel */
	const currentLink = $derived.by(() => {
		void tick;
		if (!editor || linkForm || !editor.isActive('link')) return null;
		const href = safeHref(editor.getAttributes('link').href);
		return href ? { href } : null;
	});

	function linkRange(e: Editor) {
		e.chain().extendMarkRange('link').run();
		const { from, to } = e.state.selection;
		return { from, to, text: e.state.doc.textBetween(from, to, ' ') };
	}

	function openLinkForm() {
		if (!editor) return;
		if (editor.isActive('link')) return editLink();
		const { from, to, empty } = editor.state.selection;
		const text = empty ? '' : editor.state.doc.textBetween(from, to, ' ');
		linkForm = { edit: false, fromSelection: !empty, from, to, text, href: '' };
	}

	function editLink() {
		if (!editor) return;
		const href = editor.getAttributes('link').href ?? '';
		linkForm = { edit: true, fromSelection: false, ...linkRange(editor), href };
	}

	function removeLink() {
		if (!editor) return;
		const { from, to } = linkRange(editor);
		editor.chain().setTextSelection({ from, to }).unsetLink().setTextSelection(to).run();
		dirty = true;
		save();
	}

	function submitLink() {
		if (!editor || !linkForm) return;
		const f = linkForm;
		const href = safeHref(f.href);
		if (!href) {
			linkForm = { ...f, error: 'Нужен адрес http, https или почта' };
			return;
		}
		const text = f.text.trim() || href.replace(/^mailto:/, '');
		const chain = editor.chain().focus();
		if (f.fromSelection) {
			chain.setTextSelection({ from: f.from, to: f.to }).setLink({ href }).setTextSelection(f.to);
		} else {
			// keep the other marks (bold, highlight…) of the text being renamed
			const keep = f.edit ? (editor.state.doc.nodeAt(f.from)?.marks ?? []).filter((m) => m.type.name !== 'link').map((m) => m.toJSON()) : [];
			chain
				.insertContentAt({ from: f.from, to: f.to }, { type: 'text', text, marks: [...keep, { type: 'link', attrs: { href } }] })
				.setTextSelection(f.from + text.length)
				.unsetMark('link');
		}
		chain.run();
		linkForm = null;
		dirty = true;
		save();
	}

</script>

<div
	class="rich"
	class:grow
	class:full
	class:fold
	class:joined={fold && unfolded}
	class:compact
	class:titled
	style:top={seen ? `${seen.top}px` : undefined}
	style:height={seen ? `${seen.h}px` : undefined}
	style:bottom={seen ? 'auto' : undefined}
>
	{#if full}
		<header class="full-head">
			<span>{label}</span>
			<button class="done" onclick={() => { save(); full = false; }}>Готово</button>
		</header>
	{/if}
	{#if fold && !full}
		<button
			class="hook"
			class:open={unfolded}
			aria-label={unfolded ? 'Скрыть оформление' : 'Оформление: цвет, маркер, списки'}
			aria-expanded={unfolded}
			title={unfolded ? 'Скрыть оформление' : 'Оформление'}
			onpointerdown={(e) => e.preventDefault()}
			onclick={() => {
				unfolded = !unfolded;
				swatches = null;
			}}><span></span></button
		>
	{/if}
	{#if bar}
	<div class="bar" transition:slide={{ duration: fold ? 160 : 0 }}>
		<div class="toolbar" role="toolbar" aria-label="Форматирование">
			<div class="tools">
			{#each tools as t (t.name)}
				<button
					class="tool tool-{t.name}"
					class:on={isActive(t.name)}
					aria-label={t.label}
					aria-pressed={isActive(t.name)}
					onpointerdown={(e) => e.preventDefault()}
					onclick={() => editor && t.run(editor)}>{t.icon}</button
				>
			{/each}
			<button class="tool tool-size" class:on={swatches === 'size' || !!levelNow} aria-label="Размер: текст или заголовок" aria-expanded={swatches === 'size'} onpointerdown={(e) => e.preventDefault()} onclick={() => (swatches = swatches === 'size' ? null : 'size')}
				>{#if levelNow}H<sub>{levelNow}</sub>{:else}Aa{/if}</button
			>
			<button class="tool" class:on={swatches === 'ink' || !!inkNow} aria-label="Цвет текста" aria-expanded={swatches === 'ink'} onpointerdown={(e) => e.preventDefault()} onclick={() => (swatches = swatches === 'ink' ? null : 'ink')}
				><span class="inkmark" style:color={inkNow ? `var(--ink-${inkNow})` : undefined}><Baseline size={18} /></span></button
			>
			<button class="tool" class:on={swatches === 'marker' || !!markerNow} aria-label="Маркер" aria-expanded={swatches === 'marker'} onpointerdown={(e) => e.preventDefault()} onclick={() => (swatches = swatches === 'marker' ? null : 'marker')}
				><span class="hlmark" style:background={markerNow ? MARKERS[markerNow] : undefined}><Highlighter size={17} /></span></button
			>
			{#each lists as t (t.name)}
				<button class="tool" class:on={isActive(t.name)} aria-label={t.label} aria-pressed={isActive(t.name)} onpointerdown={(e) => e.preventDefault()} onclick={() => editor && t.run(editor)}>{t.icon}</button>
			{/each}
			<button class="tool" class:on={isActive('orderedList')} aria-label="Нумерованный список" aria-pressed={isActive('orderedList')} onpointerdown={(e) => e.preventDefault()} onclick={() => editor?.chain().focus().toggleOrderedList().run()}
				><ListOrdered size={18} /></button
			>
			<button class="tool" aria-label="Убрать оформление" onpointerdown={(e) => e.preventDefault()} onclick={clear}><RemoveFormatting size={18} /></button>
			<button
				class="tool"
				class:on={isActive('link') || !!linkForm}
				aria-label="Ссылка"
				aria-pressed={isActive('link')}
				onpointerdown={(e) => e.preventDefault()}
				onclick={() => (linkForm ? (linkForm = null) : openLinkForm())}><LinkIcon size={18} /></button
			>
			</div>
			<!-- always in sight: a step back and forward, the whole screen -->
			<div class="ends">
			<button class="tool" aria-label="Отменить" title="Отменить (⌘Z)" disabled={!canUndo} onpointerdown={(e) => e.preventDefault()} onclick={() => editor?.chain().focus().undo().run()}><Undo2 size={18} /></button>
			<button class="tool" aria-label="Повторить" title="Повторить (⇧⌘Z)" disabled={!canRedo} onpointerdown={(e) => e.preventDefault()} onclick={() => editor?.chain().focus().redo().run()}><Redo2 size={18} /></button>
			<!-- on the whole screen «Готово» above brings it back -->
			{#if !full}
				<button class="tool" aria-label="На весь экран" title="На весь экран" onpointerdown={(e) => e.preventDefault()} onclick={() => (full = true)}><Maximize2 size={17} /></button>
			{/if}
			</div>
		</div>
		{#if swatches === 'size'}
			<div class="swatches sizes" role="toolbar" aria-label="Размер">
				{#each SIZES as z (z.label)}
					<button class="sz" class:on={levelNow === z.level} style:font-size="{z.px}px" aria-label={z.label} title={z.label} aria-pressed={levelNow === z.level} onpointerdown={(e) => e.preventDefault()} onclick={() => size(z.level)}>Aa</button>
				{/each}
			</div>
		{:else if swatches === 'ink'}
			<div class="swatches" role="toolbar" aria-label="Цвет текста">
				<button class="sw none" aria-label="Обычный цвет" aria-pressed={!inkNow} onpointerdown={(e) => e.preventDefault()} onclick={() => ink(null)}>A</button>
				{#each INKS as k (k)}
					<button class="sw" class:on={inkNow === k} style:--sw="var(--ink-{k})" aria-label={palette[k].name} aria-pressed={inkNow === k} onpointerdown={(e) => e.preventDefault()} onclick={() => ink(k)}>A</button>
				{/each}
			</div>
		{:else if swatches === 'marker'}
			<div class="swatches" role="toolbar" aria-label="Маркер">
				<button class="sw none" aria-label="Без маркера" aria-pressed={!markerNow} onpointerdown={(e) => e.preventDefault()} onclick={() => marker(null)}>A</button>
				{#each Object.keys(MARKERS) as k (k)}
					<button class="sw hl" class:on={markerNow === k} style:--sw={MARKERS[k as MarkerKey]} aria-label="Маркер {MARKER_NAMES[k as MarkerKey]}" aria-pressed={markerNow === k} onpointerdown={(e) => e.preventDefault()} onclick={() => marker(k as MarkerKey)}>A</button>
				{/each}
			</div>
		{/if}
	</div>
	{/if}
	{#if linkForm}
		<!-- novalidate: «example.com» without a scheme is fine, safeHref adds https:// -->
		<form
			class="link-form"
			novalidate
			aria-label={linkForm.edit ? 'Изменить ссылку' : 'Новая ссылка'}
			onsubmit={(e) => {
				e.preventDefault();
				submitLink();
			}}
		>
			{#if !linkForm.fromSelection}
				<input type="text" placeholder="Название" aria-label="Название ссылки" bind:value={linkForm.text} />
			{:else}
				<p class="link-name">«{linkForm.text}»</p>
			{/if}
			<!-- svelte-ignore a11y_autofocus -->
			<input
				type="url"
				inputmode="url"
				autocapitalize="off"
				autocomplete="off"
				placeholder="https://…"
				aria-label="Адрес ссылки"
				autofocus
				bind:value={linkForm.href}
			/>
			{#if linkForm.error}<p class="link-error" role="alert">{linkForm.error}</p>{/if}
			<div class="link-actions">
				<button type="button" class="quiet" onclick={() => (linkForm = null)}>Отмена</button>
				<button type="submit" class="primary">{linkForm.edit ? 'Сохранить' : 'Вставить'}</button>
			</div>
		</form>
	{:else if currentLink}
		<div class="link-bar" role="toolbar" aria-label="Ссылка">
			<a href={currentLink.href} target="_blank" rel="noopener noreferrer">Открыть</a>
			<button onpointerdown={(e) => e.preventDefault()} onclick={editLink}>Изменить</button>
			<button onpointerdown={(e) => e.preventDefault()} onclick={removeLink}>Убрать ссылку</button>
		</div>
	{/if}
	<div class="wrap">
		<div class="editor" bind:this={host}></div>
		{#if placeholder && empty}<p class="ph">{placeholder}</p>{/if}
	</div>
</div>

<style>
	.rich {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1 1 auto;
		min-height: 0;
	}
	/* #23: on a screen the field grows with the text up to about half the screen, then scrolls */
	.rich.grow .editor {
		flex: none;
		max-height: 45vh;
	}
	.rich.grow .editor :global(.note-editor) {
		min-height: 60px;
	}
	/* ⤢: the same editor over the whole screen, above sheets and the tab bar */
	.rich.full {
		position: fixed;
		inset: 0;
		z-index: 40;
		padding: calc(env(safe-area-inset-top) + 6px) 12px calc(env(safe-area-inset-bottom) + 10px);
		background: var(--surface);
	}
	.rich.full .editor {
		flex: 1 1 auto;
		max-height: none;
	}
	/* on a computer the whole screen is a page: a column of reading width in the middle, not a line across the monitor */
	.rich.full > :global(*) {
		box-sizing: border-box;
		width: 100%;
		max-width: 760px;
		align-self: center;
	}
	@media (min-width: 900px) {
		.rich.full {
			padding-top: 32px;
			padding-bottom: 32px;
			background: var(--bg);
		}
		.rich.full .full-head {
			font-size: 20px;
		}
		.rich.full .editor {
			padding: 12px 24px;
			background: var(--surface);
		}
		.rich.full .editor :global(.note-editor) {
			font-size: 17px;
			line-height: 1.6;
		}
		.rich.full .toolbar,
		.rich.full .swatches {
			background: var(--surface);
		}
	}
	.full-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
		font-weight: 600;
	}
	.full-head .done {
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
	}
	.wrap {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
	}
	.ph {
		position: absolute;
		top: 11px;
		left: 13px;
		right: 13px;
		margin: 0;
		color: var(--muted);
		font-size: 16px;
		pointer-events: none;
	}
	/* the toolbar and its colours as one block */
	.bar {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	/*
	 * fold (12.12.2026): the field is one card — the toolbar, when shown, is its top row — and a small hook sits on
	 * the card's top edge. The card's colour comes from the place (--field-bg), so the hook's ring cuts the border.
	 */
	.rich.fold:not(.full) {
		gap: 0;
		padding-top: 4px;
	}
	.hook {
		position: relative;
		z-index: 1;
		align-self: center;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 72px;
		height: 18px;
		margin: -9px 0 -9px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	/* a bigger target than the hook itself, mostly above the field */
	.hook::before {
		content: '';
		position: absolute;
		inset: -12px -8px -6px;
	}
	.hook span {
		width: 34px;
		height: 5px;
		border-radius: 3px;
		background: var(--muted);
		opacity: 0.5;
		box-shadow: 0 0 0 4px var(--field-bg, var(--surface));
		transition:
			width 0.16s,
			opacity 0.16s;
	}
	.hook:hover span,
	.hook.open span {
		opacity: 0.85;
	}
	.hook.open span {
		width: 22px;
	}
	.rich.fold:not(.full) .bar {
		gap: 0;
		padding: 6px 4px 2px;
		border: 1px solid var(--line);
		border-bottom: none;
		border-radius: 12px 12px 0 0;
		background: var(--field-bg, transparent);
	}
	.rich.fold:not(.full) .toolbar,
	.rich.fold:not(.full) .swatches {
		background: none;
	}
	/*
	 * folded away it is one row: the formatting scrolls sideways, ↶ ↷ ⤢ stay at its right end — the field stays a
	 * field, not a panel of buttons
	 */
	.rich.fold:not(.full) .toolbar {
		flex-wrap: nowrap;
	}
	.rich.fold:not(.full) .tools {
		display: flex;
		gap: 2px;
		flex: 1 1 auto;
		min-width: 0;
	}
	.rich.fold:not(.full) .tools,
	.rich.fold:not(.full) .swatches {
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
		-webkit-overflow-scrolling: touch;
	}
	.rich.fold:not(.full) .tools::-webkit-scrollbar,
	.rich.fold:not(.full) .swatches::-webkit-scrollbar {
		display: none;
	}
	.rich.fold:not(.full) .ends > :first-child {
		margin-left: 0;
	}
	.rich.fold:not(.full) .ends {
		display: flex;
		gap: 2px;
		flex: none;
		padding-left: 2px;
		border-left: 1px solid var(--line);
	}
	.rich.fold:not(.full) .tool {
		width: 40px;
	}
	@media (max-width: 559px) {
		.rich.fold:not(.full) .ends .tool {
			width: 36px;
		}
	}
	/* on the phone the row does not fit: its edge fades — there is more to the right */
	@media (max-width: 559px) {
		.rich.fold:not(.full) .tools {
			mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
		}
	}
	.rich.fold:not(.full) .sw {
		flex: none;
	}
	.rich.fold:not(.full) .editor {
		border-radius: 12px;
		background: var(--field-bg, transparent);
	}
	.rich.joined:not(.full) .editor {
		border-top-style: dashed;
		border-top-left-radius: 0;
		border-top-right-radius: 0;
	}
	.rich.fold:not(.full) .link-form,
	.rich.fold:not(.full) .link-bar {
		margin: 6px 0;
	}
	/* quick writing: two lines that grow with the text */
	.rich.compact .editor {
		min-height: 0;
	}
	.rich.compact .editor :global(.note-editor) {
		min-height: 52px;
	}
	.rich.compact .editor :global(.note-editor p) {
		margin: 9px 0;
	}
	/* the thought: the first paragraph of an inbox item */
	.rich.titled .editor :global(.note-editor > p:first-child),
	.rich.titled .editor :global(.note-editor > h3:first-child),
	.rich.titled .editor :global(.note-editor > h2:first-child),
	.rich.titled .editor :global(.note-editor > h1:first-child) {
		font-weight: 600;
	}
	.rich.titled .editor :global(.note-editor > p:first-child) {
		font-size: 17px;
	}
	/* buttons of one size, side by side from the left: on a wide screen they stay together, on the phone they wrap */
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		padding: 4px;
		border-radius: 10px;
		background: var(--bg);
	}
	/* the formatting flows with the row; ↶ ↷ ⤢ follow it and keep to the right of the last line */
	.tools,
	.ends {
		display: contents;
	}
	.ends > :first-child {
		margin-left: auto;
	}
	.tool:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.tool {
		flex: none;
		width: 44px;
		min-height: 40px;
		padding: 0;
		border: none;
		cursor: pointer;
		border-radius: 8px;
		background: none;
		font-size: 17px;
	}
	/* wider than a phone: all the buttons in one row */
	@media (min-width: 560px) {
		.tool {
			width: 38px;
		}
	}
	.tool.on {
		background: var(--surface);
		box-shadow: inset 0 0 0 2px var(--c);
	}
	.tool-bold {
		font-weight: 800;
	}
	.tool-italic {
		font-style: italic;
		font-family: Georgia, serif;
	}
	.tool-underline {
		text-decoration: underline;
	}
	.tool-strike {
		text-decoration: line-through;
	}
	.tool-size {
		font-weight: 700;
		font-size: 16px;
	}
	.tool-size sub {
		font-size: 11px;
	}
	.sz {
		flex: none;
		min-width: 48px;
		height: 40px;
		padding: 0 8px;
		border: 2px solid transparent;
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		font-weight: 700;
		line-height: 1;
		cursor: pointer;
	}
	.sz.on {
		border-color: var(--text);
	}
	.tool {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text);
	}
	.inkmark,
	.hlmark {
		display: inline-flex;
		padding: 1px 3px;
		border-radius: 4px;
	}
	.hlmark[style] {
		color: #1d1d1f;
	}
	.swatches {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 6px;
		border-radius: 10px;
		background: var(--bg);
	}
	.sw {
		width: 36px;
		height: 36px;
		border: 2px solid transparent;
		border-radius: 50%;
		background: var(--surface);
		color: var(--sw, var(--text));
		font-size: 17px;
		font-weight: 800;
	}
	.sw.hl {
		background: var(--sw);
		color: #1d1d1f;
	}
	.sw.none {
		border-style: dashed;
		border-color: var(--line);
		font-weight: 500;
	}
	.sw.on,
	.sw.none[aria-pressed='true'] {
		border-style: solid;
		border-color: var(--text);
	}
	.editor :global(.note-editor h1),
	.editor :global(.note-editor h2),
	.editor :global(.note-editor h3) {
		margin: 12px 0 4px;
		line-height: 1.3;
	}
	.editor :global(.note-editor h1) {
		font-size: 24px;
	}
	.editor :global(.note-editor h2) {
		font-size: 20px;
	}
	.editor :global(.note-editor h3) {
		font-size: 18px;
	}
	.editor :global(.note-editor ol) {
		padding-left: 24px;
		margin: 6px 0;
	}
	.editor :global(.note-editor mark) {
		background: #f5d76e;
		/* Tiptap writes «color: inherit» on a coloured marker: light text on a light marker in the dark theme */
		color: #1d1d1f !important;
		border-radius: 3px;
		padding: 0 2px;
	}
	.editor {
		flex: 1 1 auto;
		min-height: 120px;
		overflow-y: auto;
		border: 1px solid var(--line);
		border-radius: 10px;
		padding: 2px 12px;
		-webkit-overflow-scrolling: touch;
	}
	/* the editor's own markup is created by Tiptap, so style it globally under .editor */
	.editor :global(.note-editor) {
		outline: none;
		min-height: 110px;
		font-size: 16px;
		line-height: 1.45;
	}
	.editor :global(.note-editor p) {
		margin: 8px 0;
	}
	.editor :global(.note-editor ul) {
		padding-left: 22px;
		margin: 6px 0;
	}
	.editor :global(.note-editor a) {
		color: var(--link);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.link-form {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px;
		border-radius: 10px;
		background: var(--bg);
	}
	.link-form input {
		min-height: 40px;
		padding: 0 10px;
		border-radius: 8px;
		border: 1px solid var(--line);
		background: var(--surface);
		color: var(--text);
		font-size: 16px;
	}
	.link-name {
		margin: 0;
		font-size: 14px;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.link-error {
		margin: 0;
		font-size: 13px;
		color: #d0342c;
	}
	.link-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
	}
	.link-actions button {
		min-height: 40px;
		padding: 0 14px;
		border-radius: 8px;
		border: none;
		font-size: 15px;
	}
	.link-actions .quiet {
		background: none;
		color: var(--muted);
	}
	.link-actions .primary {
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.link-bar {
		display: flex;
		gap: 4px;
		padding: 4px;
		border-radius: 10px;
		background: var(--bg);
	}
	.link-bar a,
	.link-bar button {
		flex: 1;
		min-height: 40px;
		display: flex;
		align-items: center;
		justify-content: center;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--text);
		font-size: 14px;
		text-decoration: none;
		white-space: nowrap;
	}
	.link-bar a {
		color: var(--link);
		font-weight: 600;
	}
	.editor :global(.note-editor mark) {
		background: #f5d76e;
		color: #1d1d1f;
		border-radius: 3px;
		padding: 0 2px;
	}
	.editor :global(.note-editor ul[data-type='taskList']) {
		list-style: none;
		padding-left: 2px;
	}
	.editor :global(.note-editor ul[data-type='taskList'] > li) {
		display: flex;
		gap: 8px;
		align-items: flex-start;
	}
	.editor :global(.note-editor ul[data-type='taskList'] > li > label) {
		flex: none;
		margin-top: 9px;
	}
	.editor :global(.note-editor ul[data-type='taskList'] > li > label input) {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--c);
	}
	.editor :global(.note-editor ul[data-type='taskList'] > li > div) {
		flex: 1;
	}
	.editor :global(.note-editor ul[data-type='taskList'] > li[data-checked='true'] > div) {
		text-decoration: line-through;
		color: var(--muted);
	}
</style>
