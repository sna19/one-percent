<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import TopBar from '#lib/TopBar.svelte';
	import Segmented from '#lib/Segmented.svelte';
	import QuickCapture from '#lib/inbox/QuickCapture.svelte';
	import WordSheet from '#lib/memory/WordSheet.svelte';
	import RichEditor from '#lib/RichEditor.svelte';
	import NoteView from '#lib/NoteView.svelte';
	import { todayStr } from '#lib/dates.js';
	import { isKind, isLang, isSituation, KINDS, kindOf, LANGS, SITUATIONS, type Kind, type Lang, type MemoryDay, type MemoryWord, type Situation } from '#lib/memory.js';
	import { docToPlain } from '#lib/inbox.js';
	import type { NoteDoc } from '#lib/note.js';

	/**
	 * «Память», step 1 — «Забыл слово» (owner 14.12.2026: «начни с простого Shortcut «Забыл слово» на кнопку действия:
	 * надиктовываешь описание, язык и ситуацию… Это твой журнал потерянных слов»). Written in seconds here or by a
	 * Shortcut that opens /memory?text=…&lang=…&situation=… (saved at once); the word is found later, in three languages.
	 * 29.12.2026 (owner): «не только слов, но и практик наставлений, проработки вопросов и поведений… текст совсем
	 * нечитабельный… нет богатого редактора… опции не фильтруют по тому что выбрано». The kind is the screen's tab;
	 * the text is written in the editor of the inbox and shown whole, formatting kept; the language and the place chosen
	 * for a new record also filter the lists below (a second tap clears them — all are shown).
	 */
	let capture: QuickCapture;
	let today = $state(todayStr());
	let data = $state<MemoryDay | null>(null);
	let error = $state<string | null>(null);
	let quick = $state<RichEditor | undefined>();
	let draftEmpty = $state(true);
	let draft = $state<NoteDoc | null>(null);
	let kind = $state<Kind>('word');
	let lang = $state<Lang | null>('he');
	let situation = $state<Situation | null>(null);
	let busy = $state(false);
	let saved = $state<string | null>(null);
	let open = $state<MemoryWord | null>(null);
	const LANG_KEY = 'memory.lang';
	const KIND_KEY = 'memory.kind';
	const LANG_LABEL = Object.fromEntries(LANGS.map((l) => [l.key, l.label])) as Record<Lang, string>;
	const SIT_LABEL = Object.fromEntries(SITUATIONS.map((s) => [s.key, s.label])) as Record<Situation, string>;
	const k = $derived(kindOf(kind));

	onMount(async () => {
		const l = localStorage.getItem(LANG_KEY);
		if (l === 'all') lang = null;
		else if (isLang(l)) lang = l;
		const kk = localStorage.getItem(KIND_KEY);
		if (isKind(kk)) kind = kk;
		const q = page.url.searchParams;
		const qk = q.get('kind');
		if (isKind(qk)) kind = qk;
		const t = q.get('text')?.trim();
		if (t) {
			// from the Shortcut: written at once, and the address cleaned so a reload does not write it twice
			history.replaceState(history.state, '', '/memory');
			const ql = q.get('lang');
			const qs = q.get('situation');
			await add(t, isLang(ql) ? ql : (lang ?? 'he'), isSituation(qs) ? qs : null);
		} else await load();
		if (q.get('new')) {
			history.replaceState(history.state, '', '/memory');
			await tick();
			quick?.focus();
		}
	});
	// the tab and the language are remembered on this device; «all languages» too
	$effect(() => localStorage.setItem(KIND_KEY, kind));
	$effect(() => localStorage.setItem(LANG_KEY, lang ?? 'all'));

	async function load() {
		today = todayStr();
		const r = await fetch(`/api/memory?today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Не загрузилось: нет связи с сервером');
		data = await r.json();
		error = null;
	}
	async function post(body: Record<string, unknown>): Promise<string | null> {
		today = todayStr();
		const r = await fetch('/api/memory', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, ...body }) }).catch(() => undefined);
		if (!r) return 'Нет связи с сервером';
		if (!r.ok) return (await r.json().catch(() => null))?.message ?? 'Не сохранилось';
		data = await r.json();
		return null;
	}
	async function add(t: string | NoteDoc, l: Lang | null, s: Situation | null) {
		busy = true;
		error = await post({ action: 'add', kind, date: today, text: t, lang: l, situation: s });
		busy = false;
		if (!error) saved = typeof t === 'string' ? t : docToPlain(t).split('\n')[0];
		return !error;
	}
	const needLang = $derived(kind === 'word' && !lang);
	async function submit() {
		if (draftEmpty || needLang || busy || !quick) return;
		quick.flush();
		// the field is emptied only once saved: no connection — the text stays
		if (draft && (await add(draft, lang, situation))) (quick.take(), (draft = null));
	}
	/** what the lists show: the tab's kind, and the language (a word) and the place chosen above */
	const fits = (w: MemoryWord) => w.kind === kind && (kind !== 'word' || !lang || w.lang === lang) && (!situation || w.situation === situation);
	const openList = $derived(data ? data.open.filter(fits) : []);
	const doneList = $derived(data ? data.found.filter(fits) : []);
	const filtered = $derived((kind === 'word' && !!lang) || !!situation);
	const filterText = $derived([kind === 'word' && lang ? LANG_LABEL[lang] : null, situation ? SIT_LABEL[situation] : null].filter(Boolean).join(' · '));

	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const dayText = (d: string) => (d === today ? 'сегодня' : fmtDay.format(new Date(`${d}T00:00:00Z`)));
	const meta = (w: MemoryWord) => [w.kind === 'word' ? LANG_LABEL[w.lang] : null, w.situation ? SIT_LABEL[w.situation] : null, dayText(w.date)].filter(Boolean).join(' · ');
	const weekText = $derived.by(() => {
		if (!data?.week.total) return null;
		const by = LANGS.filter((l) => data!.week.by[l.key]).map((l) => `${l.key === 'en' ? l.label : l.label.toLowerCase()} ${data!.week.by[l.key]}`);
		return `За 7 дней: ${data.week.total} · ${by.join(', ')}`;
	});
</script>

<svelte:head><title>Память · 1%</title></svelte:head>

<main>
	<TopBar help="memory" title="Память" subtitle={k.label} onAdd={() => capture.show()} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	<div class="kinds"><Segmented bind:value={kind} options={KINDS} label="Что записываю" /></div>

	<section class="card" aria-labelledby="h-new">
		<h2 id="h-new">{kind === 'word' ? 'Забыл слово' : `Новое: ${k.label.toLowerCase()}`}</h2>
		{#if kind === 'word'}<p class="muted small">Пауза: вдох, «секунду», скажите другими словами — и дальше. Запишите, когда будет минута.</p>{/if}
		<form
			class="form"
			onsubmit={(e) => {
				e.preventDefault();
				submit();
			}}
		>
			<div class="editor">
				{#key kind}<RichEditor bind:this={quick} bind:empty={draftEmpty} doc={null} fold compact grow label={k.place} placeholder={k.place} onChange={(d) => (draft = d)} onSubmit={submit} />{/key}
			</div>
			{#if kind === 'word'}<Segmented bind:value={lang} options={LANGS} label="На каком языке не пришло слово" optional />{/if}
			<Segmented bind:value={situation} options={SITUATIONS} label="Где" optional />
			<button class="primary" disabled={draftEmpty || needLang || busy}>{needLang && !draftEmpty ? 'Выберите язык' : 'Записать'}</button>
		</form>
		{#if saved}
			<p class="saved" role="status"><Check size={16} /><span>Записано: «{saved}».{kind === 'word' ? ' Слово часто всплывает само — тогда допишите его.' : ''}</span></p>
		{/if}
	</section>

	{#if data}
		{#if filtered}
			<p class="filter muted small">Показано: {filterText} <button type="button" class="link" onclick={() => ((lang = null), (situation = null))}>Показать все</button></p>
		{/if}
		<section class="card" aria-labelledby="h-open">
			<div class="head">
				<h2 id="h-open">{k.open}</h2>
				{#if openList.length}<span class="muted small num">{openList.length}</span>{/if}
			</div>
			{#if kind === 'word' && weekText}<p class="muted small">{weekText}</p>{/if}
			{#if openList.length}
				<ul class="list">
					{#each openList as w (w.id)}
						<li>{@render row(w)}</li>
					{/each}
				</ul>
			{:else}
				<p class="muted small">{filtered ? 'По выбранному ничего не ждёт.' : kind === 'word' ? 'Ничего не ждёт. Записанное слово появится здесь, пока не найдёте его.' : 'Пусто. Запись ждёт здесь, пока не отметите её проработанной.'}</p>
			{/if}
		</section>

		{#if doneList.length}
			<section class="card" aria-labelledby="h-done">
				<div class="head">
					<h2 id="h-done">{k.done}</h2>
					<span class="muted small num">{doneList.length}</span>
				</div>
				<ul class="list">
					{#each doneList as w (w.id)}
						<li>{@render row(w, true)}</li>
					{/each}
				</ul>
			</section>
		{/if}
	{:else if !error}
		<p class="muted center">Загружаю…</p>
	{/if}
</main>

<!-- a record whole, formatting kept: a tap opens it; links inside still open -->
{#snippet row(w: MemoryWord, done = false)}
	<div
		class="row"
		role="button"
		tabindex="0"
		aria-label="Открыть запись"
		onclick={(e) => !(e.target as HTMLElement).closest('a') && (open = w)}
		onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), (open = w))}
	>
		<span class="txt">
			{#if done && w.kind === 'word'}
				<span class="t words" dir="ltr">{#each [w.he, w.en, w.ru].filter(Boolean) as x, i (i)}{i ? ' · ' : ''}<bdi>{x}</bdi>{/each}</span>
				<small class="clip" dir="auto">{w.plain}</small>
			{:else}
				<span class="t" class:muted-text={done} dir="auto"><NoteView doc={w.doc} preview /></span>
				<small>{meta(w)}</small>
			{/if}
		</span>
		<ChevronRight size={18} />
	</div>
{/snippet}

{#if open}
	<WordSheet word={open} {post} onclose={() => (open = null)} />
{/if}

<QuickCapture bind:this={capture} />

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
	.card {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}
	h2 {
		margin: 0 0 4px;
		font-size: 17px;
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
	.center {
		text-align: center;
		margin: 24px 0;
	}
	.err {
		font-weight: 600;
	}
	p {
		margin: 0 0 8px;
	}
	/* a grid column never wider than the card: the editor's toolbar scrolls inside it instead of pushing it */
	.form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}
	.editor {
		min-width: 0;
		--field-bg: var(--surface);
	}
	.primary {
		min-height: 48px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.primary:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.saved {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin: 10px 0 0;
		font-size: 14px;
	}
	.saved :global(svg) {
		flex: none;
		margin-top: 2px;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.list li + li {
		border-top: 1px solid var(--line);
	}
	.row {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		width: 100%;
		min-height: 52px;
		padding: 10px 0;
		box-sizing: border-box;
		color: var(--muted);
		text-align: start;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.row > :global(svg) {
		flex: none;
		margin-top: 3px;
	}
	.txt {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.t {
		color: var(--text);
		font-size: 16px;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}
	.t :global(.note-view p + p) {
		margin-top: 4px;
	}
	.muted-text {
		color: var(--muted);
	}
	.kinds {
		margin: 0 0 12px;
		--seg-bg: var(--surface);
	}
	/* «Наставление» is long: each tab as wide as its word */
	.kinds :global(.seg button) {
		flex: 1 1 auto;
		padding: 0 6px;
		font-size: 14px;
	}
	.filter {
		display: flex;
		align-items: baseline;
		gap: 8px;
		flex-wrap: wrap;
		margin: 0 4px 8px;
	}
	.link {
		border: none;
		background: none;
		padding: 4px 0;
		color: var(--link);
		font: inherit;
		cursor: pointer;
	}
	.words {
		font-weight: 600;
	}
	.txt small {
		font-size: 12px;
		color: var(--muted);
	}
	.txt small.clip {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
