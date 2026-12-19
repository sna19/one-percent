<script lang="ts">
	import { docToPlain, type InboxItemView, type ShowPlace } from '../inbox.js';
	import { firstTextBlock } from '../note.js';
	import { weekStart, type DateStr } from '../dates.js';
	import type { PracticeView } from '../types.js';
	import NoteInline from '../NoteInline.svelte';
	import RichEditor from '../RichEditor.svelte';
	import ItemSheet from './ItemSheet.svelte';
	import { inbox } from './state.svelte.js';

	/**
	 * 19.12.2026 (owner): «В давлении есть некоторые напоминания, которые я хочу показать прямо сверху. Я хочу доказать
	 * или отвергнуть гипотезы… записывать и делать заметки… пометим запись во входящих (показывать в давлении), а список
	 * покажем наверху… При нажатии ведет себя также как и входящие». The open inbox items marked for a screen, at its
	 * top; a tap opens the same item sheet as in «Входящие»; written here — a new inbox item already marked.
	 */
	interface Props {
		place: ShowPlace;
		today: DateStr;
		title: string;
		placeholder: string;
	}
	let { place, today, title, placeholder }: Props = $props();

	const items = $derived(inbox.open.filter((i) => i.showOn === place));
	let openItem = $state<InboxItemView | null>(null);
	let quick = $state<RichEditor | undefined>();
	let draftEmpty = $state(true);

	// the sheet's «В заметку практики / дня» need the practices; fetched when an item is first opened
	let practices = $state<PracticeView[]>([]);
	let loaded = false;
	async function loadPractices() {
		if (loaded) return;
		try {
			const r = await fetch(`/api/week?start=${weekStart(today)}&today=${today}`);
			if (r.ok) {
				practices = (await r.json()).practices ?? [];
				loaded = true;
			}
		} catch {
			/* offline: the sheet still edits, pins and closes */
		}
	}
	function tap(i: InboxItemView) {
		openItem = i;
		loadPractices();
	}

	async function save() {
		const d = quick?.take();
		if (d) await inbox.add(d, null, place);
	}

	const more = (i: InboxItemView) => docToPlain(i.text).split('\n').filter((l) => l.trim()).length > 1;
</script>

<section class="pinned" aria-label={title}>
	<h2>{title}</h2>
	{#if items.length}
		<ul>
			{#each items as i (i.clientId)}
				{@const b = firstTextBlock(i.text)}
				<li>
					<button onclick={() => tap(i)}>
						{#if b}<NoteInline nodes={b.content} links={false} />{/if}{#if more(i)}<span class="more"> …</span>{/if}
						{#if i.pending}<small> · не отправлено</small>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="write">
		<div class="field">
			<RichEditor bind:this={quick} bind:empty={draftEmpty} doc={null} fold compact grow label={title} {placeholder} onSubmit={save} />
		</div>
		{#if !draftEmpty}<button class="save" onclick={save}>Готово</button>{/if}
	</div>
</section>

{#if openItem}
	<ItemSheet item={openItem} {practices} {today} onClose={() => (openItem = null)} onChanged={() => {}} />
{/if}

<style>
	.pinned {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 0 0 6px;
		font-size: 17px;
	}
	ul {
		list-style: none;
		margin: 0 0 8px;
		padding: 0;
	}
	li button {
		display: block;
		width: 100%;
		min-height: 44px;
		padding: 10px 0;
		border: none;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: 16px;
		text-align: left;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.more,
	small {
		color: var(--muted);
	}
	small {
		font-size: 12px;
	}
	.write {
		display: flex;
		align-items: flex-end;
		gap: 8px;
	}
	.field {
		flex: 1;
		min-width: 0;
		--field-bg: var(--bg);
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
</style>
