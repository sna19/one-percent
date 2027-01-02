<script lang="ts">
	import { onMount } from 'svelte';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import { treemap } from '../treemap.js';
	import { colorOf } from '../palette.js';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import GoalImage from '../GoalImage.svelte';
	import GoalImagePicker from '../GoalImagePicker.svelte';
	import { palette, paletteKeys } from '../palette.js';
	import { ageDays, docToPlain, firstLineOf, INBOX_SORTS, sortFolders, sortItems, type InboxFolderView, type InboxItemView, type InboxSort } from '../inbox.js';
	import { appNum } from '../appSettings.svelte.js';
	import type { PracticeView } from '../types.js';
	import type { DateStr } from '../dates.js';
	import ItemSheet from './ItemSheet.svelte';
	import RichEditor from '../RichEditor.svelte';
	import NoteInline from '../NoteInline.svelte';
	import NoteView from '../NoteView.svelte';
	import { firstTextBlock } from '../note.js';
	import { inbox, memory, type Inbox } from './state.svelte.js';
	import Cloud from '@lucide/svelte/icons/cloud';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import Feed from './Feed.svelte';
	import Segmented from '../Segmented.svelte';
	import MemoryCloud from './MemoryCloud.svelte';
	import FilterChips from '../FilterChips.svelte';
	import { isLang, LANGS, type Lang } from '../memory.js';
	import { wordOf } from '../inbox.js';
	import { tapper } from '../taps.js';

	/**
	 * Spec 008 — «Входящие»: a field on top to write, the items newest first, a tap opens one for sorting,
	 * a swipe left removes, right marks done. Nothing is done from here — only sorted.
	 * 30.11.2026 — folders: the thoughts are grouped. Three looks at them — a plain list, a tree of folders, the
	 * folders as tiles; a folder is entered, and a thought written there lies in it. A row is put into a folder
	 * from its sheet, or dragged with the mouse onto a folder.
	 */
	interface Props {
		practices: PracticeView[];
		today: DateStr;
		onChanged: () => void;
		/** Spec 010: the Sunday flow inbox → review → plan; shown while last week's review waits */
		reviewNext?: boolean;
		/** 29.12.2026: the space shown — «Входящие» (default) or «Память», the same engine */
		box?: Inbox;
		/** the cursor in the write field at once (a Shortcut's /memory?new=1) */
		focusWrite?: boolean;
	}
	let { practices, today, onChanged, reviewNext = false, box = inbox, focusWrite = false }: Props = $props();
	onMount(() => {
		if (focusWrite) setTimeout(() => quick?.focus(), 300);
	});
	// svelte-ignore state_referenced_locally
	const mem = box.space === 'memory';
	/** this space's keys on the device; «Входящие» keep their old ones */
	// svelte-ignore state_referenced_locally
	const K = (k: string) => `${box.space}-${k}`;

	/* 12.12.2026: the write field is a formatted note — colour and marker by the hook above it, folded by default */
	let quick = $state<RichEditor | undefined>();
	/** the screen's «+»: the cursor into this field, so the record goes into the open folder (owner 29.12.2026) */
	export function write() {
		quick?.focus();
	}
	let draftEmpty = $state(true);
	let openItem = $state<InboxItemView | null>(null);
	// svelte-ignore state_referenced_locally
	let showHistory = $state(box.space === 'memory');
	const now = $derived(new Date(`${today}T23:59:59`));

	// ── folders ─────────────────────────────────────────────────────────────
	type View = 'feed' | 'tree' | 'folders' | 'map' | 'cloud';
	// 2.1.2027 (owner): «Первая опция — список (простой) уже не нужна. По умолчанию давай поставим то, что ты сделал»:
	// the plain list view is gone, the feed is the first and the default
	const VIEWS: [View, string, typeof Newspaper][] = [
		// 2.1.2027 (owner): «все записи, включая внутренние, как лента, которую читаешь»
		['feed', 'Лентой: все записи целиком, одна за другой', Newspaper],
		['tree', 'Деревом', FolderTree],
		['folders', 'Папками', LayoutGrid],
		['map', 'Картой: папка тем больше, чем больше в ней записей', LayoutDashboard],
		// 29.12.2026 (owner): «увидеть все слова визуально… сразу по всем пробежаться, нажать на то что интересно»
		...(mem ? ([['cloud', 'Облаком: все записи разом, ждущее — крупнее', Cloud]] as [View, string, typeof Newspaper][]) : [])
	];
	let view = $state<View>('feed');
	let sort = $state<InboxSort>('created');
	let folded = $state<Record<string, boolean>>({});
	/** the folder in the form: id null — a new one */
	let form = $state<{ id: number | null; name: string; imageKind: 'icon' | 'emoji' | 'text'; imageValue: string; color: string; kind?: string | null } | null>(null);
	let picking = $state(false);
	let formError = $state<string | null>(null);
	let mouse = $state(false);
	let dragId = $state<number | null>(null);
	let over = $state<number | 'none' | null>(null);

	const keep = (k: string, v: unknown) => {
		try {
			localStorage.setItem(k, JSON.stringify(v));
		} catch {
			/* ignore */
		}
	};
	onMount(() => {
		try {
			const v = JSON.parse(localStorage.getItem(K('view')) ?? 'null');
			if (VIEWS.some((x) => x[0] === v)) view = v;
			const so = JSON.parse(localStorage.getItem(K('sort')) ?? 'null');
			if (INBOX_SORTS.some((x) => x[0] === so)) sort = so;
			folded = JSON.parse(localStorage.getItem(K('folded')) ?? '{}') ?? {};
		} catch {
			/* ignore */
		}
		mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
	});

	const folders = $derived(sortFolders(box.folders, box.open, sort));
	const folderOf = (i: InboxItemView) => box.folders.find((f) => f.id === i.folderId) ?? null;
	/**
	 * owner 29.12.2026: «в списке слов хочу только слово… и только если выбираю слово — вижу и слово, и объяснение».
	 * A record of a folder of words is its first line (the word; the meaning follows on the next lines, seen when
	 * opened); a record of any other folder of «Память» is shown whole.
	 */
	const isWord = (i: InboxItemView) => folderOf(i)?.kind === 'words';
	const itemsOf = (id: number) => sortItems(box.open.filter((i) => i.folderId === id), sort);
	const loose = $derived(sortItems(box.open.filter((i) => !folderOf(i)), sort));
	/** the folder the screen is in; a deleted one drops back to all */
	const cur = $derived(box.current === 'none' ? 'none' : (box.folders.find((f) => f.id === box.current) ?? null));
	/*
	 * 29.12.2026, «Память»: inside a folder of words the language is chosen for the next word. Owner the same day: «если
	 * я читаю и смотрю существующие, зачем мне весь этот верхний меню… могут быть свёрнуты, только строчка для
	 * добавления текста, а при её нажатии развернутся все» — the choice shows only while writing, and it no longer
	 * filters the list (a hidden filter would hide words). The place («Встреча, Разговор…») is left to the folders.
	 */
	const wordsHere = $derived(mem && !!cur && cur !== 'none' && cur.kind === 'words');
	let lang = $state<Lang | null>('he');
	onMount(() => {
		if (!mem) return;
		const l = localStorage.getItem('memory.lang');
		lang = l === 'all' ? null : isLang(l) ? l : 'he';
	});
	$effect(() => {
		if (mem) localStorage.setItem('memory.lang', lang ?? 'all');
	});
	/** the field is being written in: its options are open until a tap elsewhere with the field empty, or «Готово» */
	let writing = $state(false);
	let compose = $state<HTMLDivElement | undefined>();
	function away(e: MouseEvent) {
		if (writing && draftEmpty && compose && !compose.contains(e.target as Node)) writing = false;
	}
	/** a folder of words, reading: the chips of the languages its words are in — the filter always in sight */
	// shown whenever the folder has words — in the list and in the cloud (owner 29.12.2026: «почему всё ещё не вижу?»)
	let langOnly = $state<Lang | 'none' | null>(null);
	const hereAll = $derived(wordsHere && cur && cur !== 'none' ? [...box.open, ...box.history.filter((i) => i.status === 'done')].filter((i) => i.folderId === cur.id) : []);
	const langChips = $derived([
		...LANGS.map((l) => ({ key: l.key as Lang | 'none', label: l.label, n: hereAll.filter((i) => i.lang === l.key).length })),
		{ key: 'none' as const, label: 'Без языка', n: hereAll.filter((i) => !i.lang).length }
	].filter((o) => o.n));
	const fits = (i: InboxItemView) => !wordsHere || !langOnly || (langOnly === 'none' ? !i.lang : i.lang === langOnly);
	// a language chosen to read is the language of the next word too
	$effect(() => {
		if (langOnly && langOnly !== 'none') lang = langOnly;
	});
	// another folder starts with all its words
	$effect(() => {
		void box.current;
		langOnly = null;
	});
	const inCur = (i: InboxItemView) => (cur === 'none' ? !folderOf(i) : cur ? i.folderId === cur.id : true);
	const shown = $derived((cur === 'none' ? loose : cur ? itemsOf(cur.id) : sortItems(box.open, sort)).filter(fits));
	/** «Память»: what was gathered here (all of it, for good); «Входящие»: the last days' history */
	const gathered = $derived(mem ? box.history.filter((i) => i.status === 'done' && inCur(i) && fits(i)) : box.history);
	const LANG_LABEL = Object.fromEntries(LANGS.map((l) => [l.key, l.label])) as Record<Lang, string>;
	const weekText = $derived.by(() => {
		if (!wordsHere || cur === 'none' || !cur) return null;
		const from = new Date(now.getTime() - 7 * 86_400_000).toISOString();
		const recent = [...box.open, ...box.history].filter((i) => i.folderId === cur.id && i.createdAt >= from);
		if (!recent.length) return null;
		const by = LANGS.map((l) => [l, recent.filter((i) => i.lang === l.key).length] as const).filter(([, n]) => n);
		return `За 7 дней: ${recent.length}${by.length ? ' · ' + by.map(([l, n]) => `${l.key === 'en' ? l.label : l.label.toLowerCase()} ${n}`).join(', ') : ''}`;
	});

	/*
	 * 19.12.2026 (owner): «дополнительный вид TreeMap, и он будет по размерам папок… текст должен быть видимый и
	 * контрастный, хороший шрифт и удобное нажатие и переход. После перехода — заходим в обычный список». The open
	 * records' folders as rectangles by their number of records; a tap goes into the folder's list, «‹ Все» — back here.
	 * The colour is a tint of the folder's own over the card, the text the screen's: contrast in both themes.
	 */
	type MapEntry = { key: number | 'none'; name: string; color: string; folder: InboxFolderView | null; n: number };
	let mapW = $state(0);
	const mapH = $derived(Math.round(Math.max(320, Math.min(560, mapW * 1.15))));
	const MAP_GAP = 4;
	const mapEntries = $derived<MapEntry[]>([
		...folders.map((f) => ({ key: f.id, name: f.name, color: f.color, folder: f, n: box.open.filter((i) => i.folderId === f.id).length })),
		{ key: 'none' as const, name: 'Без папки', color: 'slate', folder: null, n: loose.length }
	]);
	const mapCells = $derived(treemap(mapEntries, (e) => e.n, mapW, mapH));
	const emptyFolders = $derived(mapEntries.filter((e) => !e.n && e.folder));
	/**
	 * 2.1.2027 (owner): «открыл какой-то вид, выбрал папку, перешёл в ленту — пусть сохранит выбранную папку и покажет
	 * только её записи. Чтобы это работало для всех. Нажал дважды на вид — выйдет из папки в корень». Another view
	 * keeps the open folder; the view already on, tapped again, goes back to all.
	 */
	function setView(v: View) {
		if (v === view) {
			box.current = null;
			return;
		}
		view = v;
		keep(K('view'), v);
	}
	function fold(k: string) {
		folded[k] = !folded[k];
		keep(K('folded'), folded);
	}
	/** a branch's name: one tap folds it, two go into the folder (owner 2.1.2027: «свернуть одним нажатием, управлять — двумя») */
	const tapBranch = tapper();
	const branchTap = (k: number | 'none') =>
		tapBranch(
			k,
			() => fold(String(k)),
			() => (box.current = k)
		);
	/** 2.1.2027 (owner): «в опции дерева добавь „свернуть все“ через иконку» — every branch at once, and back */
	const allFolded = $derived([...folders.map((f) => String(f.id)), 'none'].every((k) => folded[k]));
	function foldAll() {
		const to = !allFolded;
		folded = Object.fromEntries([...folders.map((f) => String(f.id)), 'none'].map((k) => [k, to]));
		keep(K('folded'), folded);
	}
	function edit(f: InboxFolderView | null) {
		form = f ? { id: f.id, name: f.name, imageKind: f.imageKind, imageValue: f.imageValue, color: f.color } : { id: null, name: '', imageKind: 'text', imageValue: '', color: 'slate' };
		// «Память»: a folder of words — its records have the language, the place, three words and a phrase
		if (mem) form.kind = f?.kind === 'words' ? 'words' : null;
		formError = null;
	}
	async function saveFolder() {
		if (!form) return;
		const { id, ...fields } = form;
		try {
			const r = await box.act(id ? { action: 'folderEdit', id, ...fields } : { action: 'folderCreate', ...fields, space: box.space });
			await box.load();
			// a new folder is entered at once: the next thought goes into it
			if (!id) box.current = (r.folder as InboxFolderView).id;
			form = null;
		} catch (e) {
			formError = (e as Error).message;
		}
	}
	async function removeFolder() {
		if (!form?.id) return;
		const n = box.open.filter((i) => i.folderId === form!.id).length;
		if (!confirm(`Удалить папку «${form.name}»?${n ? ` Записи (${n}) останутся — без папки.` : ''}`)) return;
		try {
			await box.act({ action: 'folderDelete', id: form.id });
			if (box.current === form.id) box.current = null;
			form = null;
			await box.load();
		} catch (e) {
			formError = (e as Error).message;
		}
	}

	// a mouse drags a row onto a folder; a finger has the swipes and moves it from the row's sheet
	function dragStart(e: DragEvent, i: InboxItemView) {
		if (i.id === null) return e.preventDefault();
		swipe = null;
		e.dataTransfer?.setData('text/plain', String(i.id));
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
		const id = i.id;
		setTimeout(() => (dragId = id));
	}
	function dragOver(e: DragEvent, target: number | 'none') {
		if (dragId === null) return;
		e.preventDefault();
		over = target;
	}
	function drop(e: DragEvent, target: number | 'none') {
		e.preventDefault();
		const i = box.open.find((x) => x.id === dragId);
		dragId = null;
		over = null;
		const to = target === 'none' ? null : target;
		if (i && (i.folderId ?? null) !== to) box.move([i], to);
	}

	// ── «Куда?»: a swipe right throws the row into a folder — one swipe and one tap (owner 30.11.2026) ─────
	let tossing = $state<InboxItemView | null>(null);
	let tossName = $state('');
	let recent = $state<number[]>([]);
	onMount(() => {
		try {
			recent = JSON.parse(localStorage.getItem(K('recent-folders')) ?? '[]') ?? [];
		} catch {
			/* ignore */
		}
	});
	/** the folders to throw into: the ones used last come first, the item's own is left out */
	const targets = $derived.by(() => {
		const own = tossing?.folderId ?? null;
		const rank = (id: number) => (recent.indexOf(id) < 0 ? 999 : recent.indexOf(id));
		return [...folders].filter((f) => f.id !== own).sort((a, b) => rank(a.id) - rank(b.id));
	});
	function toss(i: InboxItemView) {
		tossing = i;
		tossName = '';
		formError = null;
	}
	async function tossTo(id: number | null) {
		const i = tossing;
		if (!i) return;
		tossing = null;
		if (id !== null) {
			recent = [id, ...recent.filter((x) => x !== id)].slice(0, 20);
			keep(K('recent-folders'), recent);
		}
		await box.move([i], id);
	}
	async function tossToNew() {
		try {
			const r = await box.act({ action: 'folderCreate', name: tossName, space: box.space });
			await box.load();
			await tossTo((r.folder as InboxFolderView).id);
		} catch (e) {
			formError = (e as Error).message;
		}
	}
	function tossDone() {
		const i = tossing;
		tossing = null;
		if (i) box.close(i, 'done');
	}

	async function save() {
		const d = quick?.take();
		if (d) await box.add(d, cur && cur !== 'none' ? cur.id : null, null, wordsHere ? { lang } : {});
	}

	const fmtTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
	const fmtDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
	function when(iso: string): string {
		const d = new Date(iso);
		const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
		if (days <= 0) return `сегодня, ${fmtTime.format(d)}`;
		if (days === 1) return `вчера, ${fmtTime.format(d)}`;
		return fmtDay.format(d);
	}
	/** The first paragraph whole (the rest is seen when the item is opened); a row shows it with its colours and marks */
	const firstPara = firstLineOf;
	const more = (i: InboxItemView) => docToPlain(i.text).split('\n').filter((l) => l.trim()).length > 1;

	// swipe: left → «Удалить», right → «Сделано»
	let swipe = $state<{ key: string; x0: number; y0: number; dx: number; locked: boolean } | null>(null);
	let swiped = false;
	function down(e: PointerEvent, i: InboxItemView) {
		// with a mouse the row is dragged onto a folder; «Сделано» and «Удалить» are in its sheet
		if (e.pointerType === 'mouse' && mouse) return;
		swipe = { key: i.clientId, x0: e.clientX, y0: e.clientY, dx: 0, locked: false };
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
	function up(i: InboxItemView) {
		if (!swipe) return;
		const dx = swipe.dx;
		swiped = swipe.locked;
		swipe = null;
		if (dx < -90) box.close(i, 'delete');
		else if (dx > 90) toss(i);
	}
	function tap(i: InboxItemView) {
		if (swiped) return;
		openItem = i;
	}

	const STATUS: Record<string, string> = { done: 'Сделано', deleted: 'Удалено', processed: 'Разобрано' };
	async function restore(i: InboxItemView) {
		try {
			await box.act({ action: 'restore', id: i.id });
			box.say('Снова во входящих');
		} catch (e) {
			box.error = (e as Error).message;
		}
		await box.load();
	}
</script>

{#snippet row(i: InboxItemView, chip: boolean)}
	{@const dx = swipe?.key === i.clientId ? swipe.dx : 0}
	{@const age = ageDays(i.createdAt, now)}
	{@const f = chip ? folderOf(i) : null}
	{@const b = firstTextBlock(i.text)}
	<li class="slot">
		<span class="under left" class:shown={dx > 0}>В папку…</span>
		<span class="under right" class:shown={dx < 0}>Удалить</span>
		<button
			class="item"
			style="transform: translateX({dx}px)"
			draggable={mouse && i.id !== null}
			ondragstart={(e) => dragStart(e, i)}
			ondragend={() => ((dragId = null), (over = null))}
			onpointerdown={(e) => down(e, i)}
			onpointermove={move}
			onpointerup={() => up(i)}
			onpointercancel={() => (swipe = null)}
			onclick={() => tap(i)}
		>
			{#if mem}
				<!-- «Память» is read again, not sorted: the whole record, formatted (owner 29.12.2026) -->
				{#if isWord(i)}
					<span class="t word-line" dir="auto">{#if wordOf(i)}<b class="word">{wordOf(i)}</b>{:else if b}<NoteInline nodes={b.content} links={false} />{/if}</span>
				{:else}
					<span class="t full">{#if wordOf(i)}<b class="word">{wordOf(i)}</b>{/if}<NoteView doc={i.text} preview links={false} /></span>
				{/if}
			{:else}
				<span class="t">{#if b}<NoteInline nodes={b.content} links={false} />{/if}{#if more(i)}<span class="more"> …</span>{/if}</span>
			{/if}
			<span class="meta">
				{#if mem && i.lang}{LANG_LABEL[i.lang]}{' · '}{/if}
				{#if i.showOn === 'pressure'}<span class="pin" title="Показывается в «Давлении»" aria-label="Показывается в «Давлении»"><HeartPulse size={12} /></span>{/if}
				{#if f}<span class="chip"><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={14} soft />{f.name}</span>{/if}
				{when(sort === 'updated' ? i.updatedAt : i.createdAt)}{#if sort === 'updated' && i.updatedAt !== i.createdAt}{' · изм.'}{/if}
				{#if i.pending}· не отправлено{/if}
				{#if age >= appNum('stale_days')}<span class="stale">{Math.floor(age / 7)} нед</span>{/if}
			</span>
		</button>
	</li>
{/snippet}

{#snippet rows(list: InboxItemView[], chip: boolean)}
	<ul class="items">
		{#each list as i (i.clientId)}{@render row(i, chip)}{/each}
	</ul>
{/snippet}

<div class="compose" bind:this={compose} onfocusin={() => (writing = true)}>
	<div class="write">
		<div class="field">
			<RichEditor
				bind:this={quick}
				bind:empty={draftEmpty}
				doc={null}
				fold
				compact
				grow
				label="Новая запись"
				placeholder={wordsHere ? 'Слово, а с новой строки — смысл' : cur && cur !== 'none' ? `Записать в «${cur.name}»…` : mem ? 'Записать в Память…' : 'Записать мысль…'}
				onSubmit={save}
			/>
		</div>
		{#if !draftEmpty}<button class="save" onclick={save}>Готово</button>{/if}
	</div>
	{#if wordsHere && (writing || !draftEmpty)}
		<!-- a folder of words, while writing: the language of the new word -->
		<div class="wordbar">
			<Segmented bind:value={lang} options={LANGS} label="Язык нового слова" optional />
			{#if weekText}<p class="hint left">{weekText}</p>{/if}
		</div>
	{/if}
</div>
<!-- on click, not pointerdown: folding first would shift what is being tapped -->
<svelte:document onclick={away} />

{#if box.error}<p class="error" role="alert">{box.error}</p>{/if}

<div class="bar">
	<div class="seg" role="radiogroup" aria-label="Вид">
		{#each VIEWS as [v, label, Icon] (v)}
			<button role="radio" aria-checked={view === v} class:on={view === v} aria-label={label} title={label} onclick={() => setView(v)}><Icon size={18} /></button>
		{/each}
	</div>
	<select aria-label="Порядок" value={sort} onchange={(e) => ((sort = e.currentTarget.value as InboxSort), keep(K('sort'), sort))}>
		{#each INBOX_SORTS as [k, t] (k)}<option value={k}>{t}</option>{/each}
	</select>
	<span class="tools">
	{#if view === 'tree' && !cur && folders.length}
		<button class="tool" aria-label={allFolded ? 'Развернуть все папки' : 'Свернуть все папки'} title={allFolded ? 'Развернуть все' : 'Свернуть все'} onclick={foldAll}
			>{#if allFolded}<ChevronsUpDown size={18} />{:else}<ChevronsDownUp size={18} />{/if}</button
		>
	{/if}
	<button class="tool" aria-label="Новая папка" title="Новая папка" onclick={() => edit(null)}><FolderPlus size={18} /></button>
	</span>
</div>

{#if cur && view !== 'cloud' && view !== 'feed'}
	<!-- inside a folder: the way back, its name, its menu; a row dragged onto «Все» leaves the folder -->
	<div class="crumb">
		<button class="back" class:over={over === 'none'} ondragover={(e) => dragOver(e, 'none')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'none')} onclick={() => (box.current = null)}><ChevronLeft size={18} />Все</button>
		{#if cur === 'none'}
			<span class="name"><FolderIcon size={18} /> Без папки</span>
		{:else}
			<span class="name"><GoalImage kind={cur.imageKind} value={cur.imageValue} color={cur.color} title={cur.name} size={22} /> {cur.name}</span>
			<button class="tool" aria-label="Папка: название, образ, удалить" onclick={() => edit(cur)}><Ellipsis size={18} /></button>
		{/if}
	</div>
	{#if wordsHere && hereAll.length}
		<FilterChips options={langChips} bind:value={langOnly} total={hereAll.length} label="Язык слов" all="Все языки" />
	{/if}
	{#if shown.length}
		{@render rows(shown, false)}
	{:else}
		<p class="empty">{langOnly && wordsHere ? 'На этом языке ничего не ждёт.' : mem ? 'Здесь ничего не ждёт. Запиши — ляжет сюда.' : 'В папке пусто. Запиши мысль — она ляжет сюда.'}</p>
	{/if}
{:else if view === 'folders'}
	<ul class="tiles">
		{#each folders as f (f.id)}
			{@const n = box.open.filter((i) => i.folderId === f.id).length}
			<li>
				<button class="tile" class:over={over === f.id} ondragover={(e) => dragOver(e, f.id)} ondragleave={() => (over = null)} ondrop={(e) => drop(e, f.id)} onclick={() => (box.current = f.id)}>
					<GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={40} />
					<span class="tn">{f.name}</span>
					<span class="meta">{n || 'пусто'}</span>
				</button>
			</li>
		{/each}
		{#if loose.length || folders.length}
			<li>
				<button class="tile" class:over={over === 'none'} ondragover={(e) => dragOver(e, 'none')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'none')} onclick={() => (box.current = 'none')}>
					<span class="plain"><FolderIcon size={22} /></span>
					<span class="tn">Без папки</span>
					<span class="meta">{loose.length || 'пусто'}</span>
				</button>
			</li>
		{/if}
		<li>
			<button class="tile new" onclick={() => edit(null)}><span class="plain"><FolderPlus size={22} /></span><span class="tn">Новая папка</span></button>
		</li>
	</ul>
{:else if view === 'map'}
	{#if box.open.length}
		<div class="tmap" bind:clientWidth={mapW} style:height="{mapH}px" role="group" aria-label="Папки по числу записей">
			{#each mapCells as c (c.item.key)}
				{@const e = c.item}
				{@const w = c.w - MAP_GAP}
				{@const h = c.h - MAP_GAP}
				{@const size = w >= 150 && h >= 110 ? 'big' : w >= 84 && h >= 60 ? 'mid' : 'small'}
				<button
					class="cell {size}"
					class:over={over === e.key}
					style="left:{c.x + MAP_GAP / 2}px;top:{c.y + MAP_GAP / 2}px;width:{w}px;height:{h}px;--c-light:{colorOf(e.color).light};--c-dark:{colorOf(e.color).dark}"
					aria-label="{e.name}: {e.n}"
					title="{e.name}: {e.n}"
					ondragover={(ev) => dragOver(ev, e.key)}
					ondragleave={() => (over = null)}
					ondrop={(ev) => drop(ev, e.key)}
					onclick={() => (box.current = e.key)}
				>
					{#if size !== 'small'}
						<span class="cn">
							{#if size === 'big'}{#if e.folder}<GoalImage kind={e.folder.imageKind} value={e.folder.imageValue} color={e.folder.color} title={e.folder.name} size={22} soft />{:else}<FolderIcon size={20} />{/if}{/if}
							<span class="cname">{e.name}</span>
						</span>
					{:else if h >= 44}
						<span class="cname tiny">{e.name}</span>
					{/if}
					<span class="cc">{e.n}</span>
				</button>
			{/each}
		</div>
		{#if emptyFolders.length}
			<div class="empties" aria-label="Пустые папки">
				{#each emptyFolders as e (e.key)}
					<button class="chip-btn" class:over={over === e.key} ondragover={(ev) => dragOver(ev, e.key)} ondragleave={() => (over = null)} ondrop={(ev) => drop(ev, e.key)} onclick={() => (box.current = e.key)}>
						{#if e.folder}<GoalImage kind={e.folder.imageKind} value={e.folder.imageValue} color={e.folder.color} title={e.folder.name} size={16} soft />{/if}{e.name}
					</button>
				{/each}
			</div>
		{/if}
	{:else}
		<p class="empty">{mem ? 'Память пуста. Запиши слово, наставление или вопрос.' : 'Входящие пусты. Запиши мысль — разберёшь потом.'}</p>
	{/if}
{:else if view === 'tree' && folders.length}
	{#each folders as f (f.id)}
		{@const list = itemsOf(f.id)}
		<section class="branch" class:over={over === f.id} ondragover={(e) => dragOver(e, f.id)} ondragleave={() => (over = null)} ondrop={(e) => drop(e, f.id)} aria-label={f.name}>
			<div class="bhead">
				<button class="bfold" aria-expanded={!folded[f.id]} aria-label="{folded[f.id] ? 'Раскрыть' : 'Свернуть'}: {f.name}" onclick={() => fold(String(f.id))}>
					{#if folded[f.id]}<ChevronRight size={18} />{:else}<ChevronDown size={18} />{/if}
				</button>
				<button class="bname" aria-expanded={!folded[f.id]} title="Нажатие — свернуть, два — открыть папку" onclick={() => branchTap(f.id)}>
					<GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={22} />
					<b>{f.name}</b><span class="meta">{list.length}</span>
				</button>
				<button class="tool" aria-label="{f.name}: название, образ, удалить" onclick={() => edit(f)}><Ellipsis size={18} /></button>
			</div>
			{#if !folded[f.id] && list.length}<div class="bbody">{@render rows(list, false)}</div>{/if}
		</section>
	{/each}
	<section class="branch" class:over={over === 'none'} ondragover={(e) => dragOver(e, 'none')} ondragleave={() => (over = null)} ondrop={(e) => drop(e, 'none')} aria-label="Без папки">
		<div class="bhead">
			<button class="bfold" aria-expanded={!folded.none} aria-label="{folded.none ? 'Раскрыть' : 'Свернуть'}: без папки" onclick={() => fold('none')}>
				{#if folded.none}<ChevronRight size={18} />{:else}<ChevronDown size={18} />{/if}
			</button>
			<button class="bname" aria-expanded={!folded.none} title="Нажатие — свернуть, два — открыть папку" onclick={() => branchTap('none')}><span class="plain small"><FolderIcon size={16} /></span><b>Без папки</b><span class="meta">{loose.length}</span></button>
		</div>
		{#if !folded.none && loose.length}<div class="bbody">{@render rows(loose, false)}</div>{/if}
	</section>
{:else if view === 'feed'}
	<Feed
		items={sortItems((cur === 'none' ? loose : cur ? itemsOf(cur.id) : box.open).filter(fits), sort)}
		all={box.open}
		folders={box.folders}
		{now}
		{sort}
		onOpen={(i) => (openItem = i)}
		bind:only={box.current}
	>
		{#if wordsHere && hereAll.length}
			<FilterChips options={langChips} bind:value={langOnly} total={hereAll.length} label="Язык слов" all="Все языки" />
		{/if}
	</Feed>
{:else if view === 'cloud'}
	<MemoryCloud items={[...box.open, ...box.history.filter((i) => i.status === 'done')]} folders={box.folders} {now} onOpen={(i) => (openItem = i)} bind:only={box.current} keep={fits}>
		{#if wordsHere && hereAll.length}
			<FilterChips options={langChips} bind:value={langOnly} total={hereAll.length} label="Язык слов" all="Все языки" />
		{/if}
	</MemoryCloud>
{:else if box.open.length}
	{@render rows(shown, true)}
{:else}
	<p class="empty">{mem ? 'Всё усвоено или пока пусто. Запиши — появится здесь.' : 'Входящие пусты. Запиши мысль — разберёшь потом.'}</p>
{/if}
{#if box.open.length && view !== 'cloud' && view !== 'feed'}
	<p class="hint">{mem ? 'Тап — открыть.' : 'Тап — разобрать или переложить в папку.'} {mouse ? 'Мышкой запись перетаскивается на папку.' : `Свайп вправо — в папку или «${mem ? 'усвоено' : 'сделано'}», влево — удалить.`}</p>
{/if}

{#if mem && gathered.length && view !== 'cloud'}
	<!-- «Память»: what was found or learnt stays — a tap opens it, to read again or to take it back to work -->
	<button class="hist-toggle" aria-expanded={showHistory} onclick={() => (showHistory = !showHistory)}>
		{wordsHere ? 'Найдено' : 'Усвоено'} · {gathered.length}
	</button>
	{#if showHistory}
		<ul class="items history">
			{#each gathered as i (i.clientId)}
				{@const f = !cur ? folderOf(i) : null}
				<li>
					<button class="item done-row" onclick={() => (openItem = i)}>
						{#if isWord(i)}
							{@const b = firstTextBlock(i.text)}
							<span class="t word-line" dir="auto">{#if wordOf(i)}<b class="word">{wordOf(i)}</b>{:else if b}<NoteInline nodes={b.content} links={false} />{/if}</span>
						{:else}
							<span class="t full">{#if wordOf(i)}<b class="word">{wordOf(i)}</b>{/if}<NoteView doc={i.text} preview links={false} /></span>
						{/if}
						<span class="meta">{#if f}<span class="chip"><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={14} soft />{f.name}</span>{/if}{when(i.closedAt ?? i.createdAt)}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
{:else if !mem && box.history.length}
	<button class="hist-toggle" aria-expanded={showHistory} onclick={() => (showHistory = !showHistory)}>
		История · {box.history.length}
	</button>
	{#if showHistory}
		<ul class="items history">
			{#each box.history as i (i.clientId)}
				{@const b = firstTextBlock(i.text)}
				<li class="hrow">
					<span class="t">{#if b}<NoteInline nodes={b.content} links={false} />{/if}<span class="meta">{i.target ?? STATUS[i.status]} · {when(i.closedAt ?? i.createdAt)}</span></span>
					<button class="restore" onclick={() => restore(i)}>Вернуть</button>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

{#if reviewNext}
	<a class="next" href="/review?from=week">Дальше — итоги недели →</a>
{/if}

{#if tossing}
	{@const t = tossing}
	<div class="backdrop" role="presentation" onclick={() => (tossing = null)}></div>
	<div class="sheet" role="dialog" aria-label="Куда?">
		<header><span class="title one">{firstPara(t)}</span><button class="done" onclick={() => (tossing = null)}>Отмена</button></header>
		<div class="where">
			{#each targets as f (f.id)}
				<button onclick={() => tossTo(f.id)}><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={22} /><span>{f.name}</span></button>
			{/each}
			{#if folderOf(t)}<button onclick={() => tossTo(null)}><span class="plain small"><FolderIcon size={16} /></span><span>Без папки</span></button>{/if}
		</div>
		<div class="frow">
			<input bind:value={tossName} maxlength="60" placeholder="Новая папка…" aria-label="Название новой папки" onkeydown={(e) => e.key === 'Enter' && tossName.trim() && tossToNew()} />
			{#if tossName.trim()}<button class="primary narrow" onclick={tossToNew}>Создать</button>{/if}
		</div>
		{#if formError}<p class="error" role="alert">{formError}</p>{/if}
		<button class="quiet" onclick={tossDone}>{mem ? '✓ Усвоено' : '✓ Сделано — убрать из входящих'}</button>
	</div>
{/if}

{#if form}
	{@const f = form}
	<div class="backdrop" role="presentation" onclick={() => (form = null)}></div>
	<div class="sheet" role="dialog" aria-label={f.id ? 'Папка' : 'Новая папка'}>
		<header><span class="title">{f.id ? 'Папка' : 'Новая папка'}</span><button class="done" onclick={() => (form = null)}>Отмена</button></header>
		<div class="frow">
			<button class="pic" aria-label="Образ папки" onclick={() => (picking = true)}><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name || 'П'} size={48} /></button>
			<!-- svelte-ignore a11y_autofocus -->
			<input bind:value={f.name} maxlength="60" placeholder="Название папки" aria-label="Название папки" autofocus={!f.id} onkeydown={(e) => e.key === 'Enter' && f.name.trim() && saveFolder()} />
		</div>
		<div class="colors" role="radiogroup" aria-label="Цвет">
			{#each paletteKeys as k (k)}
				<button role="radio" aria-checked={f.color === k} class:on={f.color === k} style="--c:{palette[k].light}" aria-label={palette[k].name} onclick={() => (f.color = k)}></button>
			{/each}
		</div>
		{#if mem}
			<label class="wordsw"><input type="checkbox" checked={f.kind === 'words'} onchange={(e) => (f.kind = e.currentTarget.checked ? 'words' : null)} /> Папка слов: язык, «где», три перевода и фраза</label>
		{/if}
		{#if formError}<p class="error" role="alert">{formError}</p>{/if}
		<button class="primary" disabled={!f.name.trim()} onclick={saveFolder}>{f.id ? 'Сохранить' : 'Создать и войти'}</button>
		{#if f.id}<button class="quiet" onclick={removeFolder}>Удалить папку</button>{/if}
	</div>
	{#if picking}
		<GoalImagePicker
			heading="Образ папки"
			kind={f.imageKind}
			value={f.imageValue}
			color={f.color}
			title={f.name || 'П'}
			onPick={(k, v) => ((f.imageKind = k), (f.imageValue = v), (picking = false))}
			onClose={() => (picking = false)}
		/>
	{/if}
{/if}

{#if openItem}
	<ItemSheet item={openItem} {practices} {today} {box} onClose={() => (openItem = null)} {onChanged} />
{/if}

<style>
	.wordsw {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		font-size: 15px;
	}
	.wordsw input {
		width: 20px;
		height: 20px;
	}
	.history li + li {
		margin-top: 6px;
	}
	.wordbar {
		display: grid;
		gap: 8px;
		margin: -4px 0 12px;
		--seg-bg: var(--surface);
	}
	.hint.left {
		text-align: start;
		margin: 0;
	}
	.link {
		border: none;
		background: none;
		padding: 4px 0;
		color: var(--link);
		font: inherit;
		cursor: pointer;
	}
	.word {
		font-weight: 700;
	}
	.done-row .t {
		color: var(--muted);
	}
	/* «Память», a folder of words: one line — the word */
	.t.word-line {
		display: block;
		font-size: 17px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		text-align: start;
	}
	/* «Память»: the whole record as written — paragraphs, lists, headings, marks */
	.t.full {
		display: block;
		white-space: normal;
		text-align: start;
	}
	.t.full .word {
		display: block;
		margin-bottom: 2px;
		unicode-bidi: plaintext;
	}
	.t.full :global(.note-view) {
		font-size: 16px;
		line-height: 1.45;
	}
	.t.full :global(.note-view p + p) {
		margin-top: 4px;
	}
	.write {
		display: flex;
		gap: 8px;
		align-items: flex-end;
		margin: 4px 0 12px;
	}
	.write .field {
		flex: 1;
		min-width: 0;
		--field-bg: var(--surface);
	}
	.save {
		min-height: 44px;
		padding: 0 14px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	/* the views, the order and the tools: what does not fit a phone's width goes to a second line, never off-screen */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 0 0 10px;
	}
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--surface);
	}
	.seg button,
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 36px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.seg button.on {
		background: var(--bg);
		color: var(--text);
	}
	.bar select {
		min-height: 36px;
		padding: 0 8px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 14px;
	}
	/* the tools keep to the right, on the first line or the second */
	.tools {
		display: flex;
		gap: 8px;
		margin-left: auto;
	}
	.bar .tool {
		background: var(--surface);
		color: var(--text);
	}
	.crumb {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 10px;
	}
	.back {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		padding: 0 10px 0 4px;
		border: none;
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.name {
		flex: 1;
		min-width: 0;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.over {
		outline: 2px dashed var(--text);
		outline-offset: 2px;
	}
	.tmap {
		position: relative;
		margin: 0 -2px 12px;
	}
	.cell {
		position: absolute;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 4px;
		padding: 10px 12px;
		border: none;
		border-top: 4px solid var(--c-light);
		border-radius: 12px;
		background: color-mix(in srgb, var(--c-light) 16%, var(--surface));
		color: var(--text);
		font: inherit;
		text-align: left;
		overflow: hidden;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.12s ease, filter 0.12s ease;
	}
	.cell:active {
		transform: scale(0.98);
		filter: brightness(0.96);
	}
	.cell:focus-visible {
		outline: 2px solid var(--link);
		outline-offset: 1px;
	}
	.cell.over {
		outline: 2px dashed var(--c-light);
		outline-offset: -2px;
	}
	.cell.small {
		justify-content: center;
		align-items: center;
		padding: 4px;
		text-align: center;
	}
	.cn {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}
	.cname {
		min-width: 0;
		font-size: 15px;
		font-weight: 650;
		line-height: 1.25;
		overflow: hidden;
		text-overflow: ellipsis;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow-wrap: break-word;
		hyphens: auto;
		-webkit-hyphens: auto;
	}
	.cell.big .cname {
		font-size: 17px;
	}
	.cname.tiny {
		font-size: 12px;
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.cc {
		font-size: 22px;
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.01em;
	}
	.cell.big .cc {
		font-size: 34px;
	}
	.cell.small .cc {
		font-size: 17px;
	}
	.empties {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0 0 12px;
	}
	.chip-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 36px;
		padding: 0 12px;
		border: 1px dashed var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.chip-btn.over {
		border-color: var(--link);
	}
	@media (prefers-color-scheme: dark) {
		.cell {
			border-top-color: var(--c-dark);
			background: color-mix(in srgb, var(--c-dark) 20%, var(--surface));
		}
	}
	.tiles {
		list-style: none;
		margin: 0 0 12px;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 8px;
	}
	.tile {
		width: 100%;
		min-height: 108px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 10px 6px;
		border: none;
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.tile.new {
		background: none;
		border: 1px dashed var(--line);
		color: var(--muted);
	}
	.tn {
		max-width: 100%;
		font-size: 14px;
		font-weight: 600;
		text-align: center;
		overflow: hidden;
		text-overflow: ellipsis;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}
	.plain {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: 10px;
		background: var(--bg);
		color: var(--muted);
	}
	.plain.small {
		width: 22px;
		height: 22px;
		border-radius: 6px;
	}
	.branch {
		margin-bottom: 8px;
		border-radius: 12px;
	}
	.bhead {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.bfold {
		flex: none;
		width: 32px;
		height: 40px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.bname {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 40px;
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}
	.bname b {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* the folder's items hang under it on a line, as a tree's branch */
	.bbody {
		margin-left: 15px;
		padding-left: 12px;
		border-left: 2px solid var(--line);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-right: 6px;
		vertical-align: middle;
	}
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
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 12px;
		background: var(--surface);
		border-radius: 16px 16px 0 0;
		padding: 6px 16px calc(env(safe-area-inset-bottom) + 16px);
		box-shadow: 0 -10px 30px rgb(0 0 0 / 0.2);
	}
	.sheet header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
	}
	.title {
		font-weight: 700;
	}
	.done,
	.quiet {
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.quiet {
		min-height: 44px;
		color: var(--muted);
	}
	.title.one {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* big targets for the thumb: two in a row, the last used first */
	.where {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 8px;
		max-height: 46vh;
		overflow-y: auto;
	}
	.where button {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 52px;
		padding: 0 12px;
		border: none;
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}
	.where span:last-child {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.primary.narrow {
		padding: 0 14px;
	}
	.frow {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.pic {
		flex: none;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}
	.frow input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.colors {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.colors button {
		width: 30px;
		height: 30px;
		border: 2px solid transparent;
		border-radius: 50%;
		background: var(--c);
		background-clip: padding-box;
		cursor: pointer;
	}
	.colors button.on {
		border-color: var(--text);
		box-shadow: inset 0 0 0 2px var(--surface);
	}
	.primary {
		min-height: 46px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.primary:disabled {
		opacity: 0.5;
	}
	.items {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.slot {
		position: relative;
		margin-bottom: 6px;
		border-radius: 12px;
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
	.item {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 2px;
		width: 100%;
		padding: 10px 12px;
		border: none;
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		touch-action: pan-y;
	}
	.t {
		font-size: 16px;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.more {
		color: var(--muted);
	}
	.meta {
		display: block;
		color: var(--muted);
		font-size: 12px;
	}
	.pin {
		display: inline-flex;
		margin-right: 6px;
		vertical-align: middle;
		color: var(--link);
	}
	.stale {
		margin-left: 6px;
		padding: 0 6px;
		border: 1px solid var(--line);
		border-radius: 999px;
	}
	.hint,
	.empty {
		color: var(--muted);
		font-size: 13px;
		text-align: center;
	}
	.empty {
		margin: 32px 0;
		font-size: 15px;
	}
	.hist-toggle {
		display: block;
		width: 100%;
		min-height: 44px;
		margin-top: 12px;
		border: none;
		border-top: 1px solid var(--line);
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		text-align: left;
		cursor: pointer;
	}
	.hrow {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}
	.hrow .t {
		flex: 1;
		font-size: 14px;
		color: var(--muted);
	}
	.restore {
		min-height: 36px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.next {
		display: block;
		margin: 16px 0 0;
		padding: 12px 14px;
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		text-decoration: none;
		text-align: center;
	}
	.error {
		background: var(--surface);
		border-radius: 8px;
		padding: 8px 10px;
		font-size: 14px;
	}
</style>
