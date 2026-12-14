<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import TopBar from '#lib/TopBar.svelte';
	import Segmented from '#lib/Segmented.svelte';
	import QuickCapture from '#lib/inbox/QuickCapture.svelte';
	import WordSheet from '#lib/memory/WordSheet.svelte';
	import { todayStr } from '#lib/dates.js';
	import { isLang, isSituation, LANGS, SITUATIONS, type Lang, type MemoryDay, type MemoryWord, type Situation } from '#lib/memory.js';

	/**
	 * «Память», step 1 — «Забыл слово» (owner 14.12.2026: «начни с простого Shortcut «Забыл слово» на кнопку действия:
	 * надиктовываешь описание, язык и ситуацию… Это твой журнал потерянных слов»). Written in seconds here or by a
	 * Shortcut that opens /memory?text=…&lang=…&situation=… (saved at once); the word is found later, in three languages.
	 */
	let capture: QuickCapture;
	let today = $state(todayStr());
	let data = $state<MemoryDay | null>(null);
	let error = $state<string | null>(null);
	let text = $state('');
	let lang = $state<Lang | null>('he');
	let situation = $state<Situation | null>(null);
	let busy = $state(false);
	let saved = $state<string | null>(null);
	let open = $state<MemoryWord | null>(null);
	let field = $state<HTMLTextAreaElement>();
	const LANG_KEY = 'memory.lang';

	onMount(async () => {
		const l = localStorage.getItem(LANG_KEY);
		if (isLang(l)) lang = l;
		const q = page.url.searchParams;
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
			field?.focus();
		}
	});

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
	async function add(t: string, l: Lang, s: Situation | null) {
		busy = true;
		error = await post({ action: 'add', date: today, text: t, lang: l, situation: s });
		busy = false;
		if (!error) saved = t;
		return !error;
	}
	async function submit() {
		if (!text.trim() || !lang || busy) return;
		localStorage.setItem(LANG_KEY, lang);
		if (await add(text.trim(), lang, situation)) {
			text = '';
			situation = null;
		}
	}

	const LANG_LABEL = Object.fromEntries(LANGS.map((l) => [l.key, l.label])) as Record<Lang, string>;
	const SIT_LABEL = Object.fromEntries(SITUATIONS.map((s) => [s.key, s.label])) as Record<Situation, string>;
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const dayText = (d: string) => (d === today ? 'сегодня' : fmtDay.format(new Date(`${d}T00:00:00Z`)));
	const meta = (w: MemoryWord) => [LANG_LABEL[w.lang], w.situation ? SIT_LABEL[w.situation] : null, dayText(w.date)].filter(Boolean).join(' · ');
	const weekText = $derived.by(() => {
		if (!data?.week.total) return null;
		const by = LANGS.filter((l) => data!.week.by[l.key]).map((l) => `${l.key === 'en' ? l.label : l.label.toLowerCase()} ${data!.week.by[l.key]}`);
		return `За 7 дней: ${data.week.total} · ${by.join(', ')}`;
	});
</script>

<svelte:head><title>Память · 1%</title></svelte:head>

<main>
	<TopBar help="memory" title="Память" subtitle="Забыл слово" onAdd={() => capture.show()} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	<section class="card" aria-labelledby="h-lost">
		<h2 id="h-lost">Забыл слово</h2>
		<p class="muted small">Пауза: вдох, «секунду», скажите другими словами — и дальше. Запишите, когда будет минута.</p>
		<form
			class="form"
			onsubmit={(e) => {
				e.preventDefault();
				submit();
			}}
		>
			<textarea bind:this={field} bind:value={text} rows="2" maxlength="500" dir="auto" placeholder="Что хотели сказать — другими словами" aria-label="Что хотели сказать"></textarea>
			<Segmented bind:value={lang} options={LANGS} label="На каком языке не пришло слово" />
			<Segmented bind:value={situation} options={SITUATIONS} label="Где" optional />
			<button class="primary" disabled={!text.trim() || !lang || busy}>Записать</button>
		</form>
		{#if saved}
			<p class="saved" role="status"><Check size={16} /><span>Записано: «{saved}». Слово часто всплывает само — тогда допишите его.</span></p>
		{/if}
	</section>

	{#if data}
		<section class="card" aria-labelledby="h-find">
			<div class="head">
				<h2 id="h-find">Найти слово</h2>
				{#if data.open.length}<span class="muted small num">{data.open.length}</span>{/if}
			</div>
			{#if weekText}<p class="muted small">{weekText}</p>{/if}
			{#if data.open.length}
				<ul class="list">
					{#each data.open as w (w.id)}
						<li>
							<button class="row" onclick={() => (open = w)}>
								<span class="txt"><span class="t" dir="auto">{w.text}</span><small>{meta(w)}</small></span>
								<ChevronRight size={18} />
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="muted small">Ничего не ждёт. Записанное слово появится здесь, пока не найдёте его на трёх языках.</p>
			{/if}
		</section>

		{#if data.found.length}
			<section class="card" aria-labelledby="h-found">
				<div class="head">
					<h2 id="h-found">Найдено</h2>
					<span class="muted small num">{data.found.length}</span>
				</div>
				<ul class="list">
					{#each data.found as w (w.id)}
						<li>
							<button class="row" onclick={() => (open = w)}>
								<span class="txt"><span class="t words" dir="ltr">{#each [w.he, w.en, w.ru].filter(Boolean) as x, i (i)}{i ? ' · ' : ''}<bdi>{x}</bdi>{/each}</span><small dir="auto">{w.text}</small></span>
								<ChevronRight size={18} />
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{:else if !error}
		<p class="muted center">Загружаю…</p>
	{/if}
</main>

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
	.form {
		display: grid;
		gap: 10px;
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
		resize: vertical;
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
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 52px;
		padding: 8px 0;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.txt {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
	}
	.t {
		color: var(--text);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.words {
		font-weight: 600;
	}
	.txt small {
		font-size: 12px;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
