<script lang="ts">
	import GoalImage from '../GoalImage.svelte';
	import { colorOf } from '../palette.js';
	import { firstLineOf, wordOf, type InboxFolderView, type InboxItemView } from '../inbox.js';
	import NoteView from '../NoteView.svelte';

	/**
	 * 29.12.2026 (owner): «увидеть все слова визуально как wordmap… в едином живом дизайне — и сразу по всем словам
	 * пробежаться, нажать на то что интересно». Every record of «Память» at once on one field: a found word by the word
	 * itself, another record by its first line. What still waits is large and bright (owner chose «ждущее крупнее»),
	 * a fresh one the largest; what was learnt is small and quiet. The colour is the folder's; the chips above leave one
	 * folder. A tap opens the record. The order is mixed but stable — the same place for a word every time.
	 * Owner, the same day: «покажем текст полным и отформатированным, иначе большой текст становится нечитаемым» — a
	 * word stays a pill; any other record is a card with its whole text, formatted. A record of a folder of words is a
	 * pill of its first line — the word; the meaning is seen when it is opened.
	 */
	interface Props {
		items: InboxItemView[];
		folders: InboxFolderView[];
		now: Date;
		onOpen: (i: InboxItemView) => void;
		/** the screen's open folder: a chip opens it, so what is written next goes there (owner 29.12.2026) */
		only?: number | 'none' | null;
	}
	let { items, folders, now, onOpen, only = $bindable(null) }: Props = $props();

	const folderOf = (i: InboxItemView) => folders.find((f) => f.id === i.folderId) ?? null;
	const inOnly = (i: InboxItemView) => only === null || (only === 'none' ? !folderOf(i) : i.folderId === only);

	/** the name read out and shown on hover: the word, or the record's first line */
	const label = (i: InboxItemView) => wordOf(i) || firstLineOf(i);
	/** a stable mix: the same record keeps its place */
	function hash(s: string) {
		let h = 2166136261;
		for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
		return h >>> 0;
	}
	const FRESH_DAYS = 14;
	const cells = $derived(
		items
			.filter(inOnly)
			.map((i) => {
				const f = folderOf(i);
				const waiting = i.status === 'open';
				const fresh = waiting && now.getTime() - new Date(i.createdAt).getTime() < FRESH_DAYS * 86_400_000;
				return { i, f, text: label(i), word: !!wordOf(i) || f?.kind === 'words', tier: !waiting ? 'learnt' : fresh ? 'fresh' : 'waiting', color: colorOf(f?.color ?? 'slate'), key: hash(i.clientId) };
			})
			.sort((a, b) => a.key - b.key)
	);
	const counts = $derived(
		folders
			.map((f) => ({ f, n: items.filter((i) => i.folderId === f.id).length }))
			.filter((x) => x.n)
	);
	const looseN = $derived(items.filter((i) => !folderOf(i)).length);
	const waitingN = $derived(cells.filter((c) => c.tier !== 'learnt').length);
</script>

{#if items.length}
	<div class="chips" role="radiogroup" aria-label="Какие папки">
		<button role="radio" aria-checked={only === null} class:on={only === null} onclick={() => (only = null)}>Все · {items.length}</button>
		{#each counts as { f, n } (f.id)}
			<button role="radio" aria-checked={only === f.id} class:on={only === f.id} onclick={() => (only = only === f.id ? null : f.id)}>
				<GoalImage kind={f.imageKind} value={f.imageValue} color={f.color} title={f.name} size={16} soft />{f.name} · {n}
			</button>
		{/each}
		{#if looseN}
			<button role="radio" aria-checked={only === 'none'} class:on={only === 'none'} onclick={() => (only = only === 'none' ? null : 'none')}>Без папки · {looseN}</button>
		{/if}
	</div>
	<div class="cloud" role="group" aria-label="Все записи Памяти">
		{#each cells as c, n (c.i.clientId)}
			<button
				class="w {c.tier}"
				class:card={!c.word}
				dir="auto"
				style="--c-light:{c.color.light};--c-dark:{c.color.dark};--d:{Math.min(n, 40) * 18}ms"
				title={c.f ? `${c.f.name}: ${c.text}` : c.text}
				aria-label="{c.text}{c.tier === 'learnt' ? ', усвоено' : ', ждёт'}{c.f ? `, ${c.f.name}` : ''}"
				onclick={() => onOpen(c.i)}
				>{#if c.word}{c.text}{:else}<NoteView doc={c.i.text} preview links={false} />{/if}</button
			>
		{/each}
	</div>
	<p class="legend">Крупно — ждёт{waitingN ? ` (${waitingN})` : ''}, самое крупное — свежее; мелко — усвоено. Тап — открыть.</p>
{:else}
	<p class="empty">Память пуста. Запиши слово, наставление или вопрос — оно появится здесь.</p>
{/if}

<style>
	.chips {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		scrollbar-width: none;
		margin: 0 0 12px;
		padding-bottom: 2px;
	}
	.chips button {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 14px;
		white-space: nowrap;
		cursor: pointer;
	}
	.chips button.on {
		background: var(--text);
		border-color: var(--text);
		color: var(--bg);
	}
	.cloud {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 8px 8px;
		padding: 16px 10px;
		border-radius: 16px;
		background: var(--surface);
	}
	.w {
		--c: var(--c-light);
		max-width: 100%;
		border: none;
		border-radius: 12px;
		font-family: inherit;
		color: var(--text);
		line-height: 1.2;
		text-align: center;
		overflow-wrap: anywhere;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		animation: rise 0.35s ease-out both;
		animation-delay: var(--d);
		transition: transform 0.12s ease;
	}
	.w:active {
		transform: scale(0.96);
	}
	/* waiting: a tint of the folder's colour over the card, the screen's text — readable in both themes */
	.fresh {
		padding: 7px 13px;
		font-size: 19px;
		font-weight: 700;
		background: color-mix(in srgb, var(--c) 24%, var(--surface));
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 55%, transparent);
	}
	.waiting {
		padding: 6px 12px;
		font-size: 15px;
		font-weight: 600;
		background: color-mix(in srgb, var(--c) 15%, var(--surface));
	}
	/* learnt: small and quiet, the colour only as a thin line */
	.learnt {
		padding: 4px 9px;
		font-size: 13px;
		font-weight: 400;
		color: var(--muted);
		background: none;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 35%, transparent);
	}
	/* a record that is not a word: a card with the whole text, formatted — the tier still sets its size and tint */
	.card {
		text-align: start;
		font-weight: 400;
		line-height: 1.45;
	}
	.card.fresh,
	.card.waiting {
		padding: 10px 14px;
	}
	.card.learnt {
		padding: 8px 12px;
	}
	.card :global(.note-view) {
		font-size: inherit;
		line-height: inherit;
	}
	.card.fresh {
		font-size: 17px;
	}
	.card.waiting {
		font-size: 15px;
	}
	.card :global(.note-view p + p) {
		margin-top: 4px;
	}
	@media (prefers-color-scheme: dark) {
		.w {
			--c: var(--c-dark);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.96);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.w {
			animation: none;
		}
	}
	.legend {
		margin: 8px 4px 0;
		color: var(--muted);
		font-size: 13px;
		text-align: center;
	}
	.empty {
		margin: 32px 0;
		color: var(--muted);
		font-size: 15px;
		text-align: center;
	}
</style>
