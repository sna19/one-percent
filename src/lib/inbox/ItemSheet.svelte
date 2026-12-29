<script lang="ts">
	import { goto } from '$app/navigation';
	import FilePen from '@lucide/svelte/icons/file-pen';
	import Plus from '@lucide/svelte/icons/plus';
	import Target from '@lucide/svelte/icons/target';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Check from '@lucide/svelte/icons/check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import GoalImage from '../GoalImage.svelte';
	import DayIcon from '../DayIcon.svelte';
	import PracticeTree from '../PracticeTree.svelte';
	import { colorOf } from '../palette.js';
	import { treeOfPractices } from '../tree.js';
	import { dayTitle } from '../today.js';
	import { docToPlain, joinDoc, type InboxItemView } from '../inbox.js';
	import RichEditor from '../RichEditor.svelte';
	import type { NoteDoc } from '../note.js';
	import type { PracticeView } from '../types.js';
	import { addDays, type DateStr } from '../dates.js';
	import { inbox, memory, type Inbox } from './state.svelte.js';
	import Brain from '@lucide/svelte/icons/brain';
	import InboxIcon from '@lucide/svelte/icons/inbox';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Segmented from '../Segmented.svelte';
	import { LANGS, SITUATIONS, type Lang, type Situation } from '../memory.js';

	/**
	 * Spec 008 — one inbox item: its text (editable before sorting) and the six ways to sort it.
	 * Practices are picked from the same tree as in settings; a day note asks to plan the day if needed.
	 */
	interface Props {
		item: InboxItemView;
		practices: PracticeView[];
		today: DateStr;
		onClose: () => void;
		/** after an action that changed notes or the plan: reload the week */
		onChanged: () => void;
		/** 29.12.2026: the space the record is in — «Входящие» (default) or «Память» */
		box?: Inbox;
	}
	let { item, practices, today, onClose, onChanged, box = inbox }: Props = $props();
	// svelte-ignore state_referenced_locally
	const mem = box.space === 'memory';
	/** the other space: a record moves there with its whole text (29.12.2026: «перенести из входящих в слова и обратно») */
	// svelte-ignore state_referenced_locally
	const other = mem ? inbox : memory;

	type Step = 'menu' | 'practice' | 'day' | 'goal' | 'category' | 'step' | 'folder' | 'space';
	let step = $state<Step>('menu');
	// svelte-ignore state_referenced_locally
	let day = $state<DateStr>(today);
	let busy = $state(false);
	let error = $state<string | null>(null);
	/*
	 * the thought is the first line (a title when sorted), the rest are its details (a note when sorted). Since
	 * 12.12.2026 both are one formatted note in the shared editor — the thought can be coloured and marked too; its
	 * first paragraph looks like a title, the toolbar is folded behind the hook on the field's top edge.
	 */
	let text = $state<NoteDoc | null>(null);
	let edited = false;
	let rich = $state<RichEditor | undefined>();

	const sort = $derived(box.sort);
	const tree = $derived(treeOfPractices(practices));
	/** all goals by category, also those without practices — for «Новая практика» */
	const goalTree = $derived(
		(sort?.categories ?? []).map((c) => ({
			id: c.id,
			name: c.name,
			color: c.color,
			goals: (sort?.goals ?? []).filter((g) => g.categoryId === c.id).map((g) => ({ ...g, practices: [] as PracticeView[] }))
		}))
	);
	const plannedOn = $derived(new Set(sort?.planned[day] ?? []));
	const plannedList = $derived(practices.filter((p) => plannedOn.has(p.id)));

	async function saveText() {
		rich?.flush();
		if (item.id === null || !edited || !text) return;
		const doc = joinDoc('', text);
		try {
			await box.act({ action: 'edit', id: item.id, text: doc });
			// saved: a second save of the same text would only move its «изменено»
			edited = false;
		} catch {
			/* kept on screen; the next sort uses the old text */
		}
	}

	async function close() {
		await saveText();
		await saveWord();
		await box.load();
		onClose();
	}

	async function run(body: Record<string, unknown>, done: string, after?: (r: Record<string, unknown>) => void) {
		busy = true;
		error = null;
		try {
			await saveText();
			const r = await box.act({ id: item.id, ...body });
			box.say(done);
			await box.load();
			onChanged();
			onClose();
			after?.(r);
		} catch (e) {
			const err = e as Error & { status?: number };
			if (err.status === 409 && body.action === 'dayNote') {
				const p = practices.find((x) => x.id === body.practiceId);
				if (day < today) error = 'Этот день прошёл — в его план ничего не добавить';
				else if (confirm(`«${p?.title}» нет в плане на ${dayTitle(day).toLowerCase()}. Добавить в план и записать?`))
					return run({ ...body, addToPlan: true }, done, after);
			} else error = err.message;
		} finally {
			busy = false;
		}
	}

	const toPractice = (p: PracticeView) => run({ action: 'practiceNote', practiceId: p.id }, `В заметку «Всегда»: ${p.title}`);
	const toDay = (p: PracticeView) => run({ action: 'dayNote', practiceId: p.id, date: day, today }, `В заметку дня: ${p.title}`);
	const newPractice = (goalId: number) =>
		run({ action: 'newPractice', goalId }, 'Новая практика', (r) => goto(`/settings/practice/${r.practiceId}?from=inbox`));
	const newGoal = (categoryId: number) => run({ action: 'newGoal', categoryId }, 'Новая цель', (r) => goto(`/settings/goal/${r.goalId}?from=inbox`));
	const close2 = (action: 'done' | 'delete') => {
		box.close(item, action);
		onClose();
	};

	const dayLabel = (d: DateStr) => (d === today ? 'Сегодня' : d === addDays(today, 1) ? 'Завтра' : dayTitle(d));
	const TITLES: Record<Step, string> = {
		menu: 'Запись',
		practice: 'В заметку практики',
		day: 'В заметку дня',
		goal: 'Новая практика: цель',
		category: 'Новая цель: категория',
		step: 'Дело',
		folder: 'Папка',
		space: mem ? 'Во Входящие' : 'В Память'
	};

	// 30.11.2026: the folder the item lies in; changed here — the phone's way to move it
	// svelte-ignore state_referenced_locally
	let folderId = $state<number | null>(item.folderId ?? null);
	const folder = $derived(box.folders.find((f) => f.id === folderId) ?? null);
	let newFolder = $state('');
	async function putInto(id: number | null) {
		folderId = id;
		step = 'menu';
		await saveText();
		await box.move([item], id);
	}
	// 19.12.2026: shown at the top of «Давление» as well — reminders and hypotheses to read before a reading
	// svelte-ignore state_referenced_locally
	let onPressure = $state(item.showOn === 'pressure');
	async function togglePressure() {
		onPressure = !onPressure;
		await saveText();
		await box.pin(item, onPressure ? 'pressure' : null);
	}
	/*
	 * «Память», a lost word: the language and the place, and — found — the word in three languages with a phrase from
	 * the owner's own life. Shown in a folder of words or when the record has a word already; saved on «Готово».
	 */
	// svelte-ignore state_referenced_locally
	const w0 = { lang: item.lang ?? null, situation: item.situation ?? null, he: item.he ?? '', en: item.en ?? '', ru: item.ru ?? '', phrase: item.phrase ?? '' };
	let wlang = $state<Lang | null>(w0.lang);
	let wsit = $state<Situation | null>(w0.situation);
	let words = $state<Record<Lang, string>>({ he: w0.he, en: w0.en, ru: w0.ru });
	let phrase = $state(w0.phrase);
	const showWord = $derived(mem && !item.pending && (folder?.kind === 'words' || !!(w0.he || w0.en || w0.ru || w0.lang)));
	const wordOrder = $derived([...LANGS].sort((a, b) => Number(b.key === wlang) - Number(a.key === wlang)));
	const PLACE: Record<Lang, string> = { he: 'מילה', en: 'word', ru: 'слово' };
	async function saveWord() {
		if (!mem || item.id === null) return;
		const now = { lang: wlang, situation: wsit, he: words.he, en: words.en, ru: words.ru, phrase };
		if (JSON.stringify(now) === JSON.stringify(w0)) return;
		try {
			await box.act({ action: 'word', id: item.id, ...now });
			Object.assign(w0, now);
		} catch (e) {
			error = (e as Error).message;
		}
	}
	/** «Память»: a learnt record back to work */
	async function backToWork() {
		busy = true;
		try {
			await saveText();
			await saveWord();
			await box.act({ action: 'restore', id: item.id });
			box.say('Снова в работе');
			await box.load();
			onClose();
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
	/** into a folder of the other space, or into it without a folder */
	async function across(folderId: number | null) {
		await saveText();
		await saveWord();
		await box.move([item], folderId, other.space);
		await other.load();
		onClose();
	}
	async function openSpace() {
		step = 'space';
		if (!other.folders.length) await other.load(today);
	}

	async function createAndPut() {
		error = null;
		try {
			const r = await box.act({ action: 'folderCreate', name: newFolder, space: box.space });
			newFolder = '';
			await box.load();
			await putInto((r.folder as { id: number }).id);
		} catch (e) {
			error = (e as Error).message;
		}
	}
</script>

{#snippet practiceButton(p: PracticeView, pick: (p: PracticeView) => void, mark = '')}
	<li>
		<button class="row" disabled={busy} onclick={() => pick(p)}>
			<span class="dot" style="--c:{colorOf(p.color).light}"></span>{p.title}{#if p.goalTitle !== p.title}<small>{p.goalTitle}</small>{/if}
			{#if mark}<em>{mark}</em>{/if}
		</button>
	</li>
{/snippet}

{#snippet practiceTree(pick: (p: PracticeView) => void, markPlanned: boolean)}
	<!-- #25: the practice navigator in «pick one» mode -->
	<PracticeTree
		{tree}
		storageKey="inbox-pick-tree"
		mode="one"
		onPick={(p) => !busy && pick(p)}
		note={markPlanned ? (p) => (plannedOn.has(p.id) ? 'в плане' : '') : undefined}
		chips={[{ key: 'star', label: '★ Рекомендовать', keep: (p) => p.recommended }]}
	/>
{/snippet}

<div class="backdrop" role="presentation" onclick={close}></div>
<div class="sheet" role="dialog" aria-label={TITLES[step]}>
	<header>
		{#if step === 'menu'}
			<span class="title">{TITLES.menu}</span>
		{:else}
			<button class="back" onclick={() => (step = 'menu')}><ChevronLeft size={20} />{TITLES[step]}</button>
		{/if}
		<button class="done" onclick={close}>Готово</button>
	</header>
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<div class="body">
		{#if step === 'menu'}
			{#if item.pending}
				<p class="muted">Запись ещё не отправлена: разобрать её можно, когда будет связь.</p>
				<p class="text">{docToPlain(item.text)}</p>
			{:else}
				<!-- the thought is the first line, its details below; colours, markers and lists by the hook; ⤢ — the whole screen -->
				<div class="tf">
					<RichEditor
						bind:this={rich}
						grow
						fold
						titled
						label="Запись"
						placeholder="Мысль… С новой строки — подробности"
						doc={item.text}
						onChange={(d) => ((text = d), (edited = true))}
					/>
				</div>
			{/if}
			{#if showWord}
				<!-- folded (owner 29.12.2026: «я не понимаю, что я вижу»): the word and its meaning are the text above;
				     the language, the place, the translations and a phrase are there when wanted -->
				<details class="wordf" open={!!(w0.he || w0.en || w0.ru || w0.phrase)}>
					<summary>Язык, перевод, фраза{#if wlang}<span class="sum">{LANGS.find((l) => l.key === wlang)?.label}</span>{/if}</summary>
					<div class="wbody">
					<Segmented bind:value={wlang} options={LANGS} label="На каком языке не пришло слово" optional />
					<!-- the place is left to the folders (29.12.2026); an old word keeps its own -->
					{#if w0.situation}<Segmented bind:value={wsit} options={SITUATIONS} label="Где" optional />{/if}
					<fieldset>
						<legend>Слово</legend>
						{#each wordOrder as l (l.key)}
							<label class="wrow">
								<span>{l.label}</span>
								<input bind:value={words[l.key]} maxlength="80" lang={l.key} dir={l.key === 'he' ? 'rtl' : 'ltr'} placeholder={PLACE[l.key]} autocapitalize="off" enterkeyhint="next" />
							</label>
						{/each}
					</fieldset>
					<label class="wfield">
						<span>Фраза из вашей жизни</span>
						<textarea bind:value={phrase} rows="2" maxlength="500" dir="auto" placeholder="Где и как вы это скажете"></textarea>
					</label>
					</div>
				</details>
			{/if}
			<ul class="actions">
				{#if !item.pending}
					<li>
						<button disabled={busy} onclick={() => (step = 'folder')}>
							{#if folder}<GoalImage kind={folder.imageKind} value={folder.imageValue} color={folder.color} title={folder.name} size={20} />{:else}<FolderIcon size={20} />{/if}
							Папка: {folder?.name ?? 'нет'}
						</button>
					</li>
					{#if mem}
						<li><button disabled={busy} onclick={openSpace}><InboxIcon size={20} />Во Входящие…</button></li>
						{#if item.status === 'open'}
							<li><button disabled={busy} onclick={async () => (await saveWord(), close2('done'))}><Check size={20} />{folder?.kind === 'words' ? 'Найдено' : 'Усвоено'}</button></li>
						{:else}
							<li><button disabled={busy} onclick={backToWork}><RotateCcw size={20} />Вернуть в работу</button></li>
						{/if}
					{:else}
						<li>
							<button disabled={busy} aria-pressed={onPressure} onclick={togglePressure}>
								<HeartPulse size={20} />Показывать в «Давлении»{#if onPressure}<Check size={18} class="on" />{/if}
							</button>
						</li>
						<li><button disabled={busy} onclick={openSpace}><Brain size={20} />В Память…</button></li>
						<li><button disabled={busy} onclick={() => (step = 'practice')}><FilePen size={20} />В заметку практики</button></li>
						<li><button disabled={busy} onclick={() => (step = 'day')}><DayIcon day={Number(today.slice(8))} size={20} />В заметку дня</button></li>
						<li><button disabled={busy} onclick={() => (step = 'goal')}><Plus size={20} />Новая практика</button></li>
						<li><button disabled={busy} onclick={() => (step = 'step')}><ListChecks size={20} />→ Дело</button></li>
						<li><button disabled={busy} onclick={() => (step = 'category')}><Target size={20} />Новая цель</button></li>
						<li><button disabled={busy} onclick={() => close2('done')}><Check size={20} />Сделано</button></li>
					{/if}
				{/if}
				<li><button class="quiet" disabled={busy} onclick={() => close2('delete')}><Trash2 size={20} />Удалить</button></li>
			</ul>
		{:else if step === 'folder'}
			<ul class="list">
				<li><button class="row" class:cur={folderId === null} onclick={() => putInto(null)}><FolderIcon size={18} /> Без папки</button></li>
				{#each box.folders as f (f.id)}
					<li>
						<button class="row" class:cur={folderId === f.id} onclick={() => putInto(f.id)}><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={20} /> {f.name}</button>
					</li>
				{/each}
			</ul>
			<div class="newf">
				<input bind:value={newFolder} maxlength="60" placeholder="Новая папка…" aria-label="Название новой папки" onkeydown={(e) => e.key === 'Enter' && newFolder.trim() && createAndPut()} />
				<button disabled={!newFolder.trim()} onclick={createAndPut}>Создать и положить</button>
			</div>
		{:else if step === 'space'}
			<p class="muted">Запись переедет {mem ? 'во «Входящие»' : 'в «Память»'} целиком, с текстом и оформлением, и будет ждать там.</p>
			<ul class="list">
				{#each other.folders as f (f.id)}
					<li>
						<button class="row" disabled={busy} onclick={() => across(f.id)}><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={20} /> {f.name}</button>
					</li>
				{/each}
				<li><button class="row" disabled={busy} onclick={() => across(null)}><FolderIcon size={18} /> Без папки</button></li>
			</ul>
		{:else if step === 'practice'}
			<p class="muted">Текст допишется в конец заметки «Всегда» пунктом чеклиста.</p>
			{@render practiceTree(toPractice, false)}
		{:else if step === 'day'}
			<div class="days" role="radiogroup" aria-label="День">
				{#each sort?.days ?? [today] as d (d)}
					<button role="radio" aria-checked={day === d} class:on={day === d} onclick={() => (day = d)}>{dayLabel(d)}</button>
				{/each}
			</div>
			{#if plannedList.length}
				<p class="cat">В плане этого дня</p>
				<ul class="list">
					{#each plannedList as p (p.id)}{@render practiceButton(p, toDay)}{/each}
				</ul>
				<p class="cat">Все практики</p>
			{:else}
				<p class="muted">На этот день ничего не запланировано: выбранная практика добавится в план.</p>
			{/if}
			{@render practiceTree(toDay, true)}
		{:else if step === 'step'}
			<p class="muted">Одноразовое дело сферы или цели: название — первая строка записи, остальное — заметка. Выберите, куда оно относится.</p>
			<PracticeTree tree={goalTree} storageKey="inbox-step-tree" mode="goal" onPickGoal={(g) => !busy && run({ action: 'step', goalId: g.id }, `Дело: ${g.title}`)} />
		{:else if step === 'goal'}
			<p class="muted">Название — первая строка записи, остальное — в заметку «Всегда».</p>
			<PracticeTree tree={goalTree} storageKey="inbox-goal-tree" mode="goal" onPickGoal={(g) => !busy && newPractice(g.id)} />
		{:else}
			<p class="muted">Название — первая строка записи, остальное — в «Направление — зачем».</p>
			<ul class="list">
				{#each sort?.categories ?? [] as c (c.id)}
					<li><button class="row" disabled={busy} onclick={() => newGoal(c.id)}><span class="dot" style="--c:{colorOf(c.color).light}"></span>{c.name}</button></li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.wordf {
		margin: 10px 0 4px;
	}
	.wordf summary {
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-height: 36px;
		padding: 8px 0;
		color: var(--muted);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.wordf .sum {
		font-weight: 400;
	}
	.wbody {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		margin-top: 4px;
	}
	.wordf fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		gap: 8px;
	}
	.wordf legend,
	.wfield span {
		padding: 0 0 4px;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
	}
	.wrow {
		display: grid;
		grid-template-columns: 76px minmax(0, 1fr);
		align-items: center;
		gap: 8px;
		font-size: 14px;
	}
	.wfield {
		display: grid;
		gap: 4px;
	}
	.wordf input,
	.wordf textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.wordf textarea {
		resize: vertical;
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
		max-height: 90vh;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border-radius: 16px 16px 0 0;
		padding: 6px 16px calc(env(safe-area-inset-bottom) + 12px);
		box-shadow: 0 -10px 30px rgb(0 0 0 / 0.2);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
	}
	.title {
		font-weight: 700;
		font-size: 17px;
	}
	.back,
	.done {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 16px;
		cursor: pointer;
	}
	.done {
		font-weight: 600;
	}
	.body {
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
	}
	.tf {
		margin: 6px 0 8px;
		--field-bg: var(--bg);
	}
	.row.cur {
		font-weight: 700;
	}
	.newf {
		display: flex;
		gap: 8px;
		margin-top: 12px;
	}
	.newf input {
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
	.newf button {
		min-height: 44px;
		padding: 0 12px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.newf button:disabled {
		opacity: 0.5;
	}
	.text {
		white-space: pre-wrap;
	}
	.actions,
	.list {
		list-style: none;
		margin: 8px 0;
		padding: 0;
	}
	.actions button,
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 48px;
		padding: 0 4px;
		border: none;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 16px;
		text-align: left;
		cursor: pointer;
	}
	.row {
		gap: 8px;
		min-height: 44px;
	}
	.actions :global(.on) {
		margin-left: auto;
		color: var(--link);
	}
	.row small {
		color: var(--muted);
		font-size: 12px;
	}
	.row em {
		margin-left: auto;
		font-style: normal;
		font-size: 12px;
		color: var(--muted);
	}
	.quiet {
		color: var(--muted) !important;
	}
	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--c);
	}
	.cat {
		margin: 12px 0 0;
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		border-left: 3px solid var(--c, transparent);
		padding-left: 6px;
	}
	.days {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		padding: 4px 0 8px;
	}
	.days button {
		flex: none;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.days button.on {
		background: var(--text);
		color: var(--bg);
		border-color: var(--text);
	}
	.muted {
		color: var(--muted);
		font-size: 14px;
	}
	.error {
		color: var(--text);
		background: var(--bg);
		border-radius: 8px;
		padding: 8px 10px;
		font-size: 14px;
	}
</style>
