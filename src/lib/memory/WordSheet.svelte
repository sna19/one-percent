<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Circle from '@lucide/svelte/icons/circle';
	import Sheet from '#lib/Sheet.svelte';
	import Segmented from '#lib/Segmented.svelte';
	import RichEditor from '#lib/RichEditor.svelte';
	import { KINDS, kindOf, LANGS, SITUATIONS, type Kind, type Lang, type MemoryWord, type Situation } from '#lib/memory.js';
	import type { NoteDoc } from '#lib/note.js';

	/**
	 * A lost word: what was meant, and — found — the word in Hebrew, English and Russian with a phrase from his own
	 * life (the card of the next step: «понятие → три слова»). The language it was missing in comes first.
	 * 29.12.2026: any record of «Память» — the text in the inbox's editor; a teaching, a question or a behaviour is
	 * marked «проработано» instead of being found; the kind can be changed here.
	 */
	interface Props {
		word: MemoryWord;
		post: (body: Record<string, unknown>) => Promise<string | null>;
		onclose: () => void;
	}
	let { word, post, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	const w0 = word;
	let kind = $state<Kind>(w0.kind);
	let text = $state<NoteDoc | null>(w0.doc);
	let rich = $state<RichEditor | undefined>();
	let done = $state(!!w0.foundAt);
	let lang = $state<Lang | null>(w0.lang);
	let situation = $state<Situation | null>(w0.situation);
	let words = $state<Record<Lang, string>>({ he: w0.he ?? '', en: w0.en ?? '', ru: w0.ru ?? '' });
	let phrase = $state(w0.phrase ?? '');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const order = $derived([...LANGS].sort((a, b) => Number(b.key === lang) - Number(a.key === lang)));
	const PLACE: Record<Lang, string> = { he: 'מילה', en: 'word', ru: 'слово' };

	const k = $derived(kindOf(kind));
	async function save() {
		rich?.flush();
		if (!text || busy) return;
		busy = true;
		const word = kind === 'word' ? { lang, he: words.he, en: words.en, ru: words.ru, phrase } : { done };
		error = await post({ action: 'update', id: w0.id, kind, text, situation, ...word });
		busy = false;
		if (!error) onclose();
	}
	async function del() {
		if (busy || !confirm('Удалить запись?')) return;
		busy = true;
		error = await post({ action: 'delete', id: w0.id });
		busy = false;
		if (!error) onclose();
	}
</script>

<Sheet title={kind === 'word' ? (w0.foundAt ? 'Слово' : 'Найти слово') : k.label} {onclose}>
	<form
		class="ws"
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		<div class="kinds"><Segmented bind:value={kind} options={KINDS} label="Что это" /></div>
		<div class="field">
			<span>{kind === 'word' ? 'Что хотели сказать' : 'Текст'}</span>
			<div><RichEditor bind:this={rich} grow fold label="Текст записи" placeholder={k.place} doc={text} onChange={(d) => (text = d)} /></div>
		</div>
		{#if kind === 'word'}<Segmented bind:value={lang} options={LANGS} label="На каком языке не пришло слово" />{/if}
		<Segmented bind:value={situation} options={SITUATIONS} label="Где" optional />

		{#if kind === 'word'}
			<fieldset>
				<legend>Слово</legend>
				{#each order as l (l.key)}
					<label class="word">
						<span>{l.label}</span>
						<input bind:value={words[l.key]} maxlength="80" lang={l.key} dir={l.key === 'he' ? 'rtl' : 'ltr'} placeholder={PLACE[l.key]} autocapitalize="off" enterkeyhint="next" />
					</label>
				{/each}
			</fieldset>
			<label class="field">
				<span>Фраза из вашей жизни</span>
				<textarea bind:value={phrase} rows="2" maxlength="500" dir="auto" placeholder="Где и как вы это скажете"></textarea>
			</label>
		{:else}
			<button type="button" class="done" class:on={done} role="switch" aria-checked={done} onclick={() => (done = !done)}>
				{#if done}<CircleCheck size={22} />{:else}<Circle size={22} />{/if}
				<span>{k.done}</span>
			</button>
		{/if}

		{#if error}<p class="err" role="alert">{error}</p>{/if}
		<div class="acts">
			<button type="button" class="icon" onclick={del} disabled={busy} aria-label="Удалить запись" title="Удалить"><Trash2 size={20} /></button>
			<button class="primary" disabled={!text || busy}>Сохранить</button>
		</div>
	</form>
</Sheet>

<style>
	.ws {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding: 4px 0 8px;
	}
	.field {
		display: grid;
		gap: 4px;
	}
	.field span,
	legend {
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
	}
	textarea,
	input {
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
	textarea {
		resize: vertical;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		gap: 8px;
	}
	legend {
		padding: 0 0 4px;
	}
	.word {
		display: grid;
		grid-template-columns: 76px 1fr;
		align-items: center;
		gap: 8px;
	}
	.word span {
		font-size: 14px;
	}
	.kinds :global(.seg button) {
		flex: 1 1 auto;
		padding: 0 6px;
	}
	.done {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 16px;
		cursor: pointer;
	}
	.done.on {
		color: var(--text);
		border-color: var(--text);
	}
	.acts {
		display: flex;
		gap: 8px;
	}
	.icon {
		display: inline-grid;
		place-items: center;
		width: 48px;
		min-height: 48px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--muted);
	}
	.primary {
		flex: 1;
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
	}
	.err {
		margin: 0;
		font-weight: 600;
	}
</style>
