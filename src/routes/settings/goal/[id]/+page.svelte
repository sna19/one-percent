<script lang="ts">
	import { appNum } from '#lib/appSettings.svelte.js';
	import { page } from '$app/state';
	import { backFrom } from '#lib/back.js';
	import { goto, invalidateAll } from '$app/navigation';
	import Plus from '@lucide/svelte/icons/plus';
	import Link2 from '@lucide/svelte/icons/link-2';
	import { onDestroy, untrack } from 'svelte';
	import TopBar from '#lib/TopBar.svelte';
	import { autosaver } from '#lib/autosave.svelte.js';
	import Archive from '@lucide/svelte/icons/archive';
	import Flag from '@lucide/svelte/icons/flag';
	import GoalImage from '#lib/GoalImage.svelte';
	import StepList from '#lib/StepList.svelte';
	import PracticeTree from '#lib/PracticeTree.svelte';
	import { buildTree } from '#lib/tree.js';
	import RichEditor from '#lib/RichEditor.svelte';
	import { richDoc } from '#lib/note.js';
	import GoalImagePicker from '#lib/GoalImagePicker.svelte';
	import { onMount } from 'svelte';
	import NoteView from '#lib/NoteView.svelte';
	import MilestoneForm from '#lib/milestone/MilestoneForm.svelte';
	import MilestoneCheck from '#lib/milestone/MilestoneCheck.svelte';
	import { amountLabel, budgetLabel, pace, remaining, type MilestoneView } from '#lib/milestones.js';
	import { todayStr, weekStart } from '#lib/dates.js';
	import Star from '@lucide/svelte/icons/star';
	import CalendarDays from '@lucide/svelte/icons/calendar-arrow-right';
	import WhenSheet from '#lib/WhenSheet.svelte';
	import { dayTitle } from '#lib/today.js';
	import type { PageProps } from './$types';

	/** Spec 007 C — a goal on its own screen; every change saves itself. */
	let { data }: PageProps = $props();
	const g0 = untrack(() => data.goal);

	let title = $state(g0.title);
	// #30: a goal of growth or a sphere of life (Дом, Машина, Семья) — no milestones, no ★ focus
	let kind = $state<'growth' | 'area'>((g0 as { kind?: 'growth' | 'area' }).kind ?? 'growth');
	const area = $derived(kind === 'area');
	let categoryId = $state(g0.categoryId);
	let direction = $state(g0.direction);
	// Spec 009: the old text field became a milestone (migration 0008); it is sent unchanged
	const milestoneText = g0.milestoneText;

	// 9.12.2026: the weekly mini-check — asked in «Итоги недели» while the goal is in focus
	let checkText = $state(g0.checkText ?? '');
	const checks = $derived([...(data.checks ?? [])].reverse());
	const CHECK_MARK = { yes: '●', partly: '◐', no: '○' } as const;
	const CHECK_WORD = { yes: 'сдвиг есть', partly: 'частично', no: 'без сдвига' } as const;
	const FEEL_WORD = { easy: 'легко', ok: 'в меру', hard: 'тяжело' } as const;
	const shortDate = (d: string) => `${Number(d.slice(8))}.${d.slice(5, 7)}`;
	const saver = autosaver('goal');
	// Spec 013 A: the goal's picture
	let imageKind = $state(g0.imageKind);
	let imageValue = $state(g0.imageValue);
	let picking = $state(false);

	// #26: the week's focus (★), from this week's plan
	let focusIds = $state<number[] | null>(null);
	let focusMsg = $state<string | null>(null);
	const inFocus = $derived(!!focusIds?.includes(g0.id));
	// «#19 + #22, уточнение»: this week's plan days on each practice row
	let planned = $state<Record<number, string[]> | null>(null);
	async function loadPlan() {
		const r = await fetch(`/api/plan?start=${weekStart(todayStr())}&today=${todayStr()}`).catch(() => undefined);
		if (!r?.ok) return;
		const plan = (await r.json()).plan;
		focusIds = plan?.focus ?? [];
		planned = plan?.items ?? {};
	}
	onMount(async () => {
		await loadPlan();
		// a practice just created from this goal: its screen came back here — offer the week
		let fresh: number | null = null;
		try {
			fresh = Number(sessionStorage.getItem('when-new')) || null;
			sessionStorage.removeItem('when-new');
		} catch {
			/* private mode */
		}
		const p = fresh ? practices.find((x) => x.id === fresh) : undefined;
		if (p && !planned?.[p.id]?.length) when = { p: { id: p.id, title: p.title }, later: true };
	});
	let when = $state<{ p: { id: number; title: string; defaultDays?: number[] }; later: boolean } | null>(null);
	const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
	const daysOf = (id: number) =>
		planned
			? (planned[id] ?? [])
					.map((d) => new Date(`${d}T12:00`).getDay())
					.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
					.map((d) => WD[d])
					.join(' ') || 'не в плане'
			: '';
	async function toggleFocus() {
		if (!focusIds) return;
		focusMsg = null;
		const max = appNum('goals.focus_max');
		if (!inFocus && focusIds.length >= max) {
			focusMsg = `В фокусе уже ${max} — сними одну на экране «Цели» или здесь у неё.`;
			return;
		}
		const next = inFocus ? focusIds.filter((x) => x !== g0.id) : [...focusIds, g0.id];
		const r = await fetch('/api/review', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'focus', start: weekStart(todayStr()), today: todayStr(), goalIds: next })
		}).catch(() => undefined);
		if (r?.ok) focusIds = next;
		else focusMsg = (await r?.json().catch(() => null))?.message ?? 'Нет связи с сервером';
	}
	const changed = () => saver.save({ id: g0.id, title, categoryId, direction, milestoneText, imageKind, imageValue, kind, checkText });
	const catColor = $derived(data.categories.find((c) => c.id === categoryId)?.color ?? 'slate');

	// Spec 009 D — the milestone blocks, loaded with the device's today
	type GoalMs = {
		open: MilestoneView | null;
		progress: number;
		shares: { practiceId: number; title: string; value: number }[];
		history: MilestoneView[];
		units: string[];
	};
	const today = todayStr();
	let ms = $state<GoalMs | null>(null);
	let editing = $state<'new' | 'edit' | null>(null);
	let checking = $state(false);
	async function loadMs() {
		const r = await fetch(`/api/milestones?goalId=${g0.id}&today=${today}`).catch(() => undefined);
		if (r?.ok) ms = await r.json();
	}
	onMount(async () => {
		await loadMs();
		if (page.url.searchParams.get('new') && !ms?.open) editing = 'new';
	});
	const p = $derived(ms?.open ? pace(ms.open, ms.progress, today) : null);
	const STATUS: Record<string, string> = { achieved: 'достигнут', missed: 'не достигнут', dropped: 'отменён' };
	const fmtDate = (d: string) => dayTitle(d.slice(0, 10));
	function paceLine(m: MilestoneView, done: number): string {
		const pc = pace(m, done, today);
		if (!pc) return '';
		if (m.budgetKind === 'none') return '';
		const x = Math.abs(pc.delta);
		const xs = m.budgetKind === 'sessions' ? `${Math.round(x)} зан.` : amountLabel(x, m.budgetUnit);
		if (x < (m.budgetTarget ?? 0) * 0.02) return 'идёшь в темпе';
		return pc.delta > 0 ? `опережаешь на ${xs}` : `отстаёшь на ${xs}`;
	}
	onDestroy(() => saver.flush());

	const categories = $derived(data.categories.filter((c) => !c.archivedAt || c.id === g0.categoryId));
	const practices = $derived(data.practices.filter((p) => p.goalId === g0.id && !p.archivedAt));

	// #22: add practices from the goal; the practice screen comes back here
	const from = page.url.searchParams.get('from');
	const practiceQuery = `goal=${g0.id}${from ? `&from=${from}` : ''}`;
	let attaching = $state(false);
	let addError = $state<string | null>(null);
	const others = $derived(
		buildTree(data.categories, data.goals, data.practices)
			.map((c) => ({ ...c, goals: c.goals.filter((g) => g.id !== g0.id && g.practices.length) }))
			.filter((c) => c.goals.length)
	);
	async function post(action: string, body: Record<string, unknown>) {
		const r = await fetch(`/api/settings/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
		const j = await r?.json().catch(() => null);
		if (!r?.ok) throw new Error(j?.message ?? 'Нет связи с сервером');
		return j;
	}
	async function addPractice() {
		addError = null;
		try {
			await saver.flush();
			const { id } = await post('newPractice', { goalId: g0.id });
			try {
				sessionStorage.setItem('when-new', String(id));
			} catch {
				/* the sheet just won't open by itself */
			}
			goto(`/settings/practice/${id}?new=1&${practiceQuery}`);
		} catch (e) {
			addError = (e as Error).message;
		}
	}
	async function attach(p: { id: number; title: string }, fromGoal: string) {
		if (!confirm(`Перенести «${p.title}» из цели «${fromGoal}» в «${title}»? Отметки и заметки переедут вместе с ней.`)) return;
		try {
			await post('attach', { id: p.id, goalId: g0.id });
			attaching = false;
			await invalidateAll();
			if (!planned?.[p.id]?.length) when = { p: { id: p.id, title: p.title }, later: true };
		} catch (e) {
			addError = (e as Error).message;
		}
	}

	async function archive() {
		await saver.flush();
		await fetch('/api/settings/archive', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ kind: 'goal', id: g0.id })
		});
		goto('/settings');
	}
</script>

<svelte:head><title>{title} · Настройки</title></svelte:head>

<main>
	<TopBar help="goal" title={title || 'Цель'} back={page.url.searchParams.get('from') ? backFrom(page.url.searchParams) : { label: 'Настройки', href: '/settings' }} menu={[{ label: 'В архив', icon: Archive, onclick: archive }]} />
	<p class="status" aria-live="polite">
		{saver.state.status === 'saving' ? 'Сохраняю…' : saver.state.status === 'saved' ? 'Сохранено' : saver.state.status === 'error' ? saver.state.message : ''}
	</p>

	<div class="image-row">
		<button class="image" onclick={() => (picking = true)} aria-label="Образ цели: изменить">
			<GoalImage kind={imageKind} value={imageValue} color={catColor} {title} size={52} />
			<span>Образ — изменить</span>
		</button>
		<!-- #26: ★ — this goal is in the week's focus; ☆ puts it there -->
		{#if focusIds && !area}
			<button class="focus-star" class:on={inFocus} aria-pressed={inFocus} onclick={toggleFocus}
				><Star size={20} fill={inFocus ? 'currentColor' : 'none'} />{inFocus ? 'В фокусе' : 'В фокус'}</button
			>
		{/if}
	</div>
	{#if focusMsg}<p class="status" role="alert">{focusMsg}</p>{/if}
	{#if picking}
		<GoalImagePicker
			kind={imageKind}
			value={imageValue}
			color={catColor}
			{title}
			onPick={(k, v) => {
				imageKind = k;
				imageValue = v;
				picking = false;
				changed();
			}}
			onClose={() => (picking = false)}
		/>
	{/if}

	<div class="card">
		<div class="kind" role="radiogroup" aria-label="Вид">
			<button role="radio" aria-checked={!area} class:on={!area} onclick={() => ((kind = 'growth'), changed())}>Цель роста</button>
			<button role="radio" aria-checked={area} class:on={area} onclick={() => ((kind = 'area'), changed())}>Сфера жизни</button>
		</div>
		<p class="kind-hint">
			{area
				? 'Сфера — Дом, Машина, Семья: её дела и повторяющиеся практики идут на «Сегодня» первыми, простыми строками. Без майлстонов и фокуса.'
				: 'Цель роста: её практики — навыки с минимумом и нормой, майлстоны и ★ фокус недели.'}
		</p>
		<label>Название <input bind:value={title} oninput={changed} /></label>
		<label
			>Категория
			<select bind:value={categoryId} onchange={changed}>
				{#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
			</select>
		</label>
		<div class="field">
			<span class="flabel">Направление — зачем{area ? ' (необязательно)' : ''}</span>
			<!-- #23: the same editor as notes; plain text written before opens as paragraphs -->
			<RichEditor
				grow
				label="Зачем"
				placeholder={area ? 'Что сюда входит — по желанию' : 'Зачем тебе эта цель?'}
				doc={richDoc(direction)}
				onChange={(d) => {
					direction = d ? JSON.stringify(d) : '';
					changed();
				}}
			/>
		</div>
	</div>

	{#if !area}
	<h2 class="with-icon"><Flag size={14} />Майлстон</h2>
	{#if editing}
		<MilestoneForm
			goalId={g0.id}
			m={editing === 'edit' ? ms?.open : null}
			units={ms?.units ?? []}
			{today}
			onDone={async () => {
				editing = null;
				await loadMs();
			}}
			onCancel={() => (editing = null)}
		/>
	{:else if ms?.open}
		{@const m = ms.open}
		<div class="card ms">
			<p class="ms-title">{m.title}</p>
			{#if m.criterion}<div class="crit"><NoteView doc={m.criterion} readonly /></div>{/if}
			<p class="muted">
				{m.dueDate ? `Срок: ${fmtDate(m.dueDate)} · ${remaining(m.dueDate, today)}` : 'Без срока'}
			</p>
			{#if m.budgetKind !== 'none' && m.budgetTarget}
				<div class="bar" role="img" aria-label="Прогресс: {budgetLabel(m, ms.progress)}">
					<span class="fill" style="width:{Math.min(100, (ms.progress / m.budgetTarget) * 100)}%"></span>
					{#if p}<span class="mark" style="left:{Math.min(100, p.timeShare * 100)}%" title="ожидаемое к сегодня"></span>{/if}
				</div>
				<p class="muted">{budgetLabel(m, ms.progress)}{paceLine(m, ms.progress) ? ` · ${paceLine(m, ms.progress)}` : ''}</p>
			{:else if p}
				<div class="bar time" role="img" aria-label="Прошло времени: {Math.round(p.timeShare * 100)}%">
					<span class="fill" style="width:{p.timeShare * 100}%"></span>
				</div>
				<p class="muted">Прошло {Math.round(p.timeShare * 100)}% времени</p>
			{/if}
			{#if checking}
				<MilestoneCheck
					{m}
					{today}
					from="settings"
					onChanged={async () => {
						checking = false;
						await loadMs();
					}}
				/>
			{:else}
				<div class="ms-actions">
					<button onclick={() => (editing = 'edit')}>Изменить</button>
					<button onclick={() => (checking = true)}>Проверить сейчас</button>
				</div>
			{/if}
		</div>
		{#if ms.shares.length}
			<h2>Вклад практик</h2>
			<ul class="list shares">
				{#each ms.shares as s (s.practiceId)}
					<li>
						<span>{s.title}</span><span class="muted">{m.budgetKind === 'sessions' ? `${s.value} дн` : amountLabel(s.value, m.budgetUnit)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	{:else if ms}
		<div class="card">
			<p class="muted">Открытого майлстона нет. Поставь проверяемую точку со сроком — она будет видна на карточках.</p>
			<button class="primary" onclick={() => (editing = 'new')}>Новый майлстон</button>
		</div>
	{/if}
	{/if}

	{#if !area}
		<!-- 9.12.2026: a delayed test without warming up says more than how a session felt (research, §3 and §11) -->
		<h2>Мини-проверка недели</h2>
		<div class="card">
			<label class="check-q"
				>Что сделать без разминки, чтобы увидеть сдвиг
				<input bind:value={checkText} oninput={changed} maxlength="200" placeholder="Например: прочитать абзац без словаря" /></label
			>
			<p class="muted">Спрашивается в «Итогах недели», пока цель в фокусе: есть ли сдвиг и как шло.</p>
			{#if checks.length}
				<ol class="checks" aria-label="Проверки по неделям">
					{#each checks as c (c.weekStart)}
						<li title="{shortDate(c.weekStart)}: {c.result ? CHECK_WORD[c.result] : 'без ответа'}{c.feel ? `, ${FEEL_WORD[c.feel]}` : ''}">
							<span class="cm" aria-hidden="true">{c.result ? CHECK_MARK[c.result] : '·'}</span>
							<span class="cd">{shortDate(c.weekStart)}</span>
							{#if c.feel}<span class="cf">{FEEL_WORD[c.feel]}</span>{/if}
						</li>
					{/each}
				</ol>
				<p class="muted legend">● сдвиг есть · ◐ частично · ○ без сдвига</p>
			{/if}
		</div>
	{/if}

	<!-- #28 / #30: the goal's deeds stand above its practices -->
	<h2>Дела</h2>
	<StepList goalId={g0.id} practices={practices.map((p) => ({ id: p.id, title: p.title }))} />

	<h2>{area ? 'Повторяющиеся дела — практики сферы' : 'Практики цели'}</h2>
	<ul class="list">
		{#each practices as p (p.id)}
			<li class="prow">
				<a href="/settings/practice/{p.id}?{practiceQuery}"><span>{p.title}</span>{#if planned}<small class:off={!planned[p.id]?.length}>{daysOf(p.id)}</small>{/if}</a>
				<button class="when" aria-label="{p.title}: когда" title="Когда" onclick={() => (when = { p: { id: p.id, title: p.title }, later: false })}><CalendarDays size={20} /></button>
			</li>
		{:else}
			<li class="empty">Пока нет</li>
		{/each}
	</ul>
	<!-- #22: the goal is widened here — new practices and existing ones are added from the goal itself -->
	<div class="add-row">
		<button onclick={addPractice}><Plus size={18} />Практика</button>
		<button onclick={() => (attaching = true)}><Link2 size={18} />Привязать существующую</button>
	</div>
	{#if addError}<p class="status" role="alert">{addError}</p>{/if}

	{#if attaching}
		<div class="backdrop" role="presentation" onclick={() => (attaching = false)}></div>
		<div class="sheet" role="dialog" aria-label="Привязать практику">
			<header>
				<span class="sheet-title">Привязать к «{title}»</span>
				<button class="done" onclick={() => (attaching = false)}>Готово</button>
			</header>
			<div class="sheet-body">
				<!-- #25: the practice navigator, «pick one»; the goal's own practices are left out -->
				<PracticeTree tree={others} storageKey="attach-tree" mode="one" onPick={(p, g) => attach(p, g.title)} />
			</div>
		</div>
	{/if}

	{#if when}
		<WhenSheet
			p={when.p}
			{today}
			from="goals"
			heading={when.later ? 'Добавить в неделю?' : 'Когда'}
			later={when.later}
			onClose={() => (when = null)}
			onChanged={loadPlan}
		/>
	{/if}

	{#if data.volumesDone.length}
		<!-- #24: volumes gone through (books read) -->
		<h2>Пройденный путь</h2>
		<ul class="list hist">
			{#each data.volumesDone as v (v.id)}
				<li>
					<span>{v.label}<small>{String(v.total).replace('.', ',')} {v.unit} · {fmtDate(v.startedOn)} – {fmtDate(v.finishedOn)}</small></span>
				</li>
			{/each}
		</ul>
	{/if}

	{#if ms?.history.length}
		<h2>История майлстонов</h2>
		<ul class="list hist">
			{#each ms.history as h (h.id)}
				<li>
					<span>{h.title}<small>{STATUS[h.status]} · {h.closedAt ? fmtDate(h.closedAt) : ''}{h.reviewNote ? ` · ${h.reviewNote}` : ''}</small></span>
				</li>
			{/each}
		</ul>
	{/if}
</main>

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px calc(env(safe-area-inset-bottom) + 32px);
	}
	.status {
		min-height: 18px;
		margin: -4px 0 6px;
		font-size: 13px;
		color: var(--muted);
	}
	h2 {
		font-size: 13px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		margin: 22px 0 8px;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px;
		background: var(--surface);
		border-radius: 12px;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
		color: var(--muted);
	}
	input,
	select {
		font: inherit;
		font-size: 17px;
		min-height: 44px;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
		width: 100%;
		box-sizing: border-box;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--surface);
		border-radius: 12px;
		overflow: hidden;
	}
	.list li + li {
		border-top: 1px solid var(--line);
	}
	.list a,
	.empty {
		display: flex;
		align-items: center;
		min-height: 48px;
		padding: 0 14px;
		color: var(--text);
		text-decoration: none;
	}
	.empty {
		color: var(--muted);
	}
	.prow {
		display: flex;
		align-items: center;
	}
	.prow a {
		flex: 1;
		min-width: 0;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
	}
	.prow small {
		font-size: 12px;
		color: var(--text);
	}
	.prow small.off {
		color: var(--muted);
	}
	.when {
		flex: none;
		width: 48px;
		height: 48px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.flabel {
		font-size: 13px;
		color: var(--muted);
	}
	.add-row {
		display: flex;
		gap: 8px;
		margin-top: 8px;
	}
	.add-row button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 15px;
		cursor: pointer;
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
		max-height: 75vh;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		padding: 8px 16px calc(env(safe-area-inset-bottom) + 12px);
		background: var(--bg);
		border-radius: 16px 16px 0 0;
	}
	.sheet header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
	}
	.sheet-title {
		font-weight: 700;
	}
	.done {
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.sheet-body {
		overflow-y: auto;
	}
	.kind {
		display: flex;
		gap: 4px;
		padding: 3px;
		border-radius: 10px;
		background: var(--bg);
	}
	.kind button {
		flex: 1;
		min-height: 36px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.kind button.on {
		background: var(--surface);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.15);
		font-weight: 600;
	}
	.kind-hint {
		margin: -4px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	.image-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	.focus-star {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.focus-star.on {
		color: var(--text);
		border-color: var(--text);
	}
	.image {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 0 0 12px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.with-icon {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.ms {
		gap: 8px;
	}
	.ms-title {
		margin: 0;
		font-size: 18px;
		font-weight: 600;
	}
	.crit {
		font-size: 15px;
	}
	.muted {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}
	/* progress: fill = done, the thin mark = where an even pace would be today */
	.bar {
		position: relative;
		height: 10px;
		border-radius: 5px;
		background: var(--bg);
		overflow: visible;
	}
	.bar .fill {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 5px;
		background: var(--text);
		opacity: 0.75;
	}
	.bar.time .fill {
		opacity: 0.35;
	}
	.bar .mark {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		background: var(--muted);
	}
	.ms-actions {
		display: flex;
		gap: 8px;
	}
	.ms-actions button,
	.primary {
		min-height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.primary {
		align-self: flex-start;
		border: none;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.shares li,
	.hist li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 6px 14px;
	}
	.hist small {
		display: block;
		color: var(--muted);
		font-size: 12px;
	}
	.check-q {
		display: grid;
		gap: 6px;
	}
	.checks {
		display: flex;
		gap: 4px;
		overflow-x: auto;
		list-style: none;
		margin: 10px 0 0;
		padding: 0;
	}
	.checks li {
		flex: none;
		display: grid;
		justify-items: center;
		min-width: 48px;
		gap: 2px;
	}
	.cm {
		font-size: 20px;
		line-height: 1;
	}
	.cd,
	.cf {
		font-size: 12px;
		color: var(--muted);
	}
	.legend {
		font-size: 13px;
	}
</style>
