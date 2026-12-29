<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import TopBar from '#lib/TopBar.svelte';
	import InboxScreen from '#lib/inbox/InboxScreen.svelte';
	import { memory } from '#lib/inbox/state.svelte.js';
	import { todayStr } from '#lib/dates.js';
	import { isLang, isSituation } from '#lib/memory.js';

	/**
	 * «Память» (owner 14.12.2026: «в 1% разработаем эти аппликации и я смогу тренировать мою память»).
	 * 29.12.2026 (owner chose «один движок» and «стать папками»): the same screen as «Входящие» — folders (Слова,
	 * Наставления, Вопросы, Поведение and the owner's own), the list, the tree, the tiles, the map, and the cloud of every record;
	 * the inbox's editor; a record moves to «Входящие» and back with its whole text. A folder of words keeps the
	 * language, the place, three words and a phrase.
	 * A Shortcut opens /memory?text=…&lang=…&situation=…[&kind=question] — written at once into the folder of that kind
	 * (words by default); /memory?new=1 — the folder of words with the cursor in the field.
	 */
	// «+» writes here, into the open folder — not into «Входящие» (owner 29.12.2026: «я выбрал папку и уже там»)
	let screen: InboxScreen;
	const today = todayStr();

	const folderOf = (kind: string) => memory.folders.find((f) => f.kind === kind) ?? null;
	onMount(async () => {
		await memory.init(today);
		const q = page.url.searchParams;
		const text = q.get('text')?.trim();
		const kind = q.get('kind') ?? 'words';
		if (text || q.get('new')) {
			// the address cleaned, so a reload does not write it twice
			history.replaceState(history.state, '', '/memory');
			const f = folderOf(kind) ?? folderOf('words');
			if (f) memory.current = f.id;
		}
		if (text) {
			const lang = q.get('lang');
			const situation = q.get('situation');
			await memory.add(text, memory.current === null || memory.current === 'none' ? null : memory.current, null, {
				lang: isLang(lang) ? lang : null,
				situation: isSituation(situation) ? situation : null
			});
		}
	});
	const cur = $derived(typeof memory.current === 'number' ? memory.folders.find((f) => f.id === memory.current) : null);
	const waiting = $derived(memory.open.length);
</script>

<svelte:head><title>Память · 1%</title></svelte:head>

<main>
	<TopBar help="memory" title="Память" subtitle={cur ? cur.name : waiting ? `ждёт: ${waiting}` : ''} onAdd={() => screen.write()} addLabel="Записать в Память" />
	<InboxScreen bind:this={screen} box={memory} practices={[]} {today} onChanged={() => {}} focusWrite={!!page.url.searchParams.get('new')} />
</main>

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
</style>
