<script lang="ts">
	import type { Snippet } from 'svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GoalImage from '../GoalImage.svelte';
	import NoteView from '../NoteView.svelte';
	import FilterChips from '../FilterChips.svelte';
	import { colorOf } from '../palette.js';
	import { tapper } from '../taps.js';
	import { docToPlain, wordOf, type InboxFolderView, type InboxItemView, type InboxSort } from '../inbox.js';

	/**
	 * 2.1.2027 (owner): «Во входящих, в памяти, я хочу увидеть все записи включая внутренние, как лента, которую
	 * читаешь. Красивое разделение, бегущее пальцем. Если текст большой, то свёрнут, а внизу „продолжить“ — и сразу же
	 * раскрывается. Если я в категории, то лента только из этой категории». Every record — in folders or not — whole
	 * and formatted, one card after another, split by day; a long one is folded with «Продолжить». The chips above
	 * are the screen's open folder (the same as the cloud's): the feed of one folder.
	 */
	interface Props {
		/** what the feed shows, filtered and in order */
		items: InboxItemView[];
		/** every record of the space, for the chips' counts */
		all: InboxItemView[];
		folders: InboxFolderView[];
		now: Date;
		sort: InboxSort;
		onOpen: (i: InboxItemView) => void;
		only?: number | 'none' | null;
		children?: Snippet;
	}
	let { items, all, folders, now, sort, onOpen, only = $bindable(null), children }: Props = $props();

	const folderOf = (i: InboxItemView) => folders.find((f) => f.id === i.folderId) ?? null;
	const chips = $derived([
		...folders.map((f) => ({ key: f.id as number | 'none', label: f.name, color: f.color, n: all.filter((i) => i.folderId === f.id).length })).filter((o) => o.n),
		...(all.some((i) => !folderOf(i)) ? [{ key: 'none' as const, label: 'Без папки', n: all.filter((i) => !folderOf(i)).length }] : [])
	]);

	/** long: more than a phone screen's worth — folded until «Продолжить» */
	const isLong = (i: InboxItemView) => {
		const t = docToPlain(i.text);
		return t.length > 450 || t.split('\n').filter((l) => l.trim()).length > 8;
	};
	/*
	 * 2.1.2027 (owner): «Свернуть одним нажатием, а управлять и редактировать — двумя нажатиями. Так я смогу лучше
	 * управлять экраном». One tap on a card: whole ↔ folded; two taps: the record's sheet — change, move, delete.
	 * Owner the same day: «сворачивание должно вернуться к тем количествам строчек, что и до нажатия „продолжить“» —
	 * a long one folds back to the look at its beginning it started as; a short one folds to its first line.
	 */
	type Shape = 'full' | 'line' | 'look';
	let shapes = $state<Record<string, Shape>>({});
	const shapeOf = (i: InboxItemView): Shape => shapes[i.clientId] ?? (isLong(i) ? 'look' : 'full');
	const tap = tapper();
	const tapCard = (i: InboxItemView) =>
		tap(
			i.clientId,
			() => (shapes[i.clientId] = shapeOf(i) !== 'full' ? 'full' : isLong(i) ? 'look' : 'line'),
			() => onOpen(i)
		);

	const fmtTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
	const fmtDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
	const fmtDayYear = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
	const stamp = (i: InboxItemView) => (sort === 'updated' ? i.updatedAt : i.createdAt);
	const dayKey = (iso: string) => {
		const d = new Date(iso);
		return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
	};
	function dayTitle(iso: string): string {
		const d = new Date(iso);
		const today = new Date(now);
		today.setHours(0, 0, 0, 0);
		const that = new Date(d);
		that.setHours(0, 0, 0, 0);
		const days = Math.round((today.getTime() - that.getTime()) / 86_400_000);
		if (days <= 0) return 'Сегодня';
		if (days === 1) return 'Вчера';
		return d.getFullYear() === now.getFullYear() ? fmtDay.format(d) : fmtDayYear.format(d);
	}
	/** by day for the date orders; one run for «по имени» */
	const groups = $derived.by(() => {
		if (sort === 'name') return [{ key: 'all', title: '', items }];
		const out: { key: string; title: string; items: InboxItemView[] }[] = [];
		for (const i of items) {
			const k = dayKey(stamp(i));
			const last = out.at(-1);
			if (last?.key === k) last.items.push(i);
			else out.push({ key: k, title: dayTitle(stamp(i)), items: [i] });
		}
		return out;
	});
</script>

{#if chips.length > 1 || only !== null}
	<FilterChips options={chips} bind:value={only} total={all.length} label="Какие папки" pick="Папки">
		{#snippet icon(k)}
			{@const f = folders.find((x) => x.id === k)}
			{#if f}<GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={16} soft />{/if}
		{/snippet}
	</FilterChips>
{/if}
{@render children?.()}

{#if items.length}
	<div class="feed">
		{#each groups as g (g.key)}
			{#if g.title}<h3 class="day">{g.title}</h3>{/if}
			{#each g.items as i (i.clientId)}
				{@const f = folderOf(i)}
				{@const long = isLong(i)}
				{@const shape = shapeOf(i)}
				{@const c = colorOf(f?.color ?? 'slate')}
				<article class="card" style="--c-light:{c.light};--c-dark:{c.dark}">
					<header>
						{#if f && only === null}<span class="chip"><GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={14} soft />{f.name}</span>{/if}
						<span class="when">{fmtTime.format(new Date(stamp(i)))}{#if i.pending}{' · не отправлено'}{/if}</span>
						<button class="tool" aria-label="Открыть запись" title="Открыть: изменить, в папку, удалить" onclick={() => onOpen(i)}><Ellipsis size={18} /></button>
					</header>
					<div
						class="body {shape}"
						role="button"
						tabindex="0"
						aria-expanded={shape === 'full'}
						aria-label="{shape === 'full' ? 'Свернуть' : 'Развернуть'}; два нажатия — изменить"
						onclick={() => tapCard(i)}
						onkeydown={(e) => e.key === 'Enter' && tapCard(i)}
					>
						{#if wordOf(i)}<p class="word" dir="auto">{wordOf(i)}</p>{/if}
						<NoteView doc={i.text} preview />
					</div>
					{#if long && shape !== 'line'}
						<button class="cont" aria-expanded={shape === 'full'} onclick={() => (shapes[i.clientId] = shape === 'full' ? 'look' : 'full')}>{shape === 'full' ? 'Свернуть' : 'Продолжить'}</button>
					{/if}
				</article>
			{/each}
		{/each}
	</div>
{:else}
	<p class="empty">Здесь пока нет записей.</p>
{/if}

<style>
	.feed {
		display: grid;
		gap: 12px;
		margin-bottom: 12px;
	}
	.day {
		position: sticky;
		top: 0;
		z-index: 2;
		margin: 8px 0 -4px;
		padding: 6px 4px;
		background: var(--bg);
		color: var(--muted);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.02em;
	}
	.card {
		--c: var(--c-light);
		position: relative;
		padding: 10px 16px 14px;
		border-radius: 16px;
		background: var(--surface);
		box-shadow: inset 4px 0 0 var(--c);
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
		min-height: 32px;
		margin-bottom: 2px;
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
	.tool {
		flex: none;
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 32px;
		margin-right: -8px;
		border: none;
		border-radius: 10px;
		background: none;
		color: var(--muted);
		cursor: pointer;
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
	/* a long record: about eight lines, fading out over the card */
	.body.look {
		max-height: 12em;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
		mask-image: linear-gradient(to bottom, #000 70%, transparent);
	}
	/* folded by a tap: the first line only */
	.body.line {
		max-height: 1.7em;
		overflow: hidden;
		-webkit-mask-image: linear-gradient(to bottom, #000 60%, transparent);
		mask-image: linear-gradient(to bottom, #000 60%, transparent);
	}
	.word {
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
	.empty {
		margin: 24px 8px;
		color: var(--muted);
		text-align: center;
	}
</style>
