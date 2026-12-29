<script lang="ts">
	import GoalImage from '../GoalImage.svelte';
	import { colorOf } from '../palette.js';
	import { firstLineOf, wordOf, type InboxFolderView, type InboxItemView } from '../inbox.js';

	/**
	 * 29.12.2026 (owner): «увидеть все слова визуально как wordmap… в едином живом дизайне — и сразу по всем словам
	 * пробежаться, нажать на то что интересно». Every record of «Память» at once on one field: a found word by the word
	 * itself, another record by its first line. What still waits is large and bright (owner chose «ждущее крупнее»),
	 * a fresh one the largest; what was learnt is small and quiet. The colour is the folder's; the chips above leave one
	 * folder. A tap opens the record. The order is mixed but stable — the same place for a word every time.
	 */
	interface Props {
		items: InboxItemView[];
		folders: InboxFolderView[];
		now: Date;
		onOpen: (i: InboxItemView) => void;
	}
	let { items, folders, now, onOpen }: Props = $props();

	let only = $state<number | 'none' | null>(null);
	const folderOf = (i: InboxItemView) => folders.find((f) => f.id === i.folderId) ?? null;
	const inOnly = (i: InboxItemView) => only === null || (only === 'none' ? !folderOf(i) : i.folderId === only);

	/** a short label: the word, or the first line cut at a word near 28 letters — a map, not a list */
	function label(i: InboxItemView): string {
		const w = wordOf(i);
		if (w) return w;
		const t = firstLineOf(i);
		if (t.length <= 28) return t;
		const cut = t.slice(0, 28);
		return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 16)).trim()}…`;
	}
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
				return { i, f, text: label(i), tier: !waiting ? 'learnt' : fresh ? 'fresh' : 'waiting', color: colorOf(f?.color ?? 'slate'), key: hash(i.clientId) };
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
				dir="auto"
				style="--c-light:{c.color.light};--c-dark:{c.color.dark};--d:{Math.min(n, 40) * 18}ms"
				title={c.f ? `${c.f.name}: ${c.text}` : c.text}
				aria-label="{c.text}{c.tier === 'learnt' ? ', усвоено' : ', ждёт'}{c.f ? `, ${c.f.name}` : ''}"
				onclick={() => onOpen(c.i)}>{c.text}</button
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
