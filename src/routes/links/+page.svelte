<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Plus from '@lucide/svelte/icons/plus';
	import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import X from '@lucide/svelte/icons/x';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import LinkIcon from '@lucide/svelte/icons/link';
	import Check from '@lucide/svelte/icons/check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TopBar from '#lib/TopBar.svelte';
	import Sheet from '#lib/Sheet.svelte';
	import { keyOf, nav } from '#lib/nav.svelte.js';
	import type { LinkFolderView, LinksData, LinkView } from '#lib/server/links.js';

	/**
	 * «Ссылки», 2.1.2027 (owner): «Всего-то: добавить, убрать, создать папку, перенести между папками. Всё… Это модуль,
	 * отдельный… работа с папками должна максимально упроститься. Это должно быть быстро и просто». Folders and links
	 * of their own, nothing of goals. The field adds into the open folder (pasted text — every address in it); a tap
	 * opens the site; ⋯ — the title, the address, the folder, delete.
	 * The same day: «Возможно показ в виде дерева?» — one screen, a branch per folder with its links; a branch folds
	 * (remembered); + on a branch writes the next link into it; a folder tapped in a link's sheet moves it at once.
	 */
	let data = $state<LinksData | null>(null);
	let error = $state<string | null>(null);
	let toast = $state<string | null>(null);
	/** where the field writes: a folder chosen by its + (null — without a folder) */
	let target = $state<number | null>(null);
	let folded = $state<(number | 'none')[]>([]);
	let draft = $state('');
	let query = $state('');
	let field = $state<HTMLInputElement | undefined>();

	onMount(async () => {
		try {
			folded = JSON.parse(localStorage.getItem('links-tree-folded') ?? '[]');
		} catch {
			/* private mode */
		}
		await load();
		nav.restore(keyOf(page.url));
	});

	async function load() {
		const r = await fetch('/api/links').catch(() => undefined);
		if (!r?.ok) return (error = 'Ссылки не загрузились: нет связи с сервером');
		data = await r.json();
		error = null;
	}
	async function post(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
		const r = await fetch('/api/links', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
		if (!r) {
			error = 'Не сохранилось: нет связи с сервером';
			return null;
		}
		const j = await r.json().catch(() => null);
		if (!r.ok) {
			error = j?.message ?? 'Не сохранилось';
			return null;
		}
		data = { folders: j.folders, links: j.links };
		error = null;
		return j;
	}
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	function say(msg: string) {
		toast = msg;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 2200);
	}

	function fold(k: number | 'none') {
		folded = folded.includes(k) ? folded.filter((x) => x !== k) : [...folded, k];
		try {
			localStorage.setItem('links-tree-folded', JSON.stringify(folded));
		} catch {
			/* not critical */
		}
	}
	/** «Свернуть все» (owner 2.1.2027, the same icon as in «Входящих» tree) — every branch at once, and back */
	const branchKeys = $derived<(number | 'none')[]>([...(data?.folders ?? []).map((f) => f.id), 'none']);
	const allFolded = $derived(branchKeys.every((k) => folded.includes(k)));
	function foldAll() {
		folded = allFolded ? [] : [...branchKeys];
		try {
			localStorage.setItem('links-tree-folded', JSON.stringify(folded));
		} catch {
			/* not critical */
		}
	}
	/** + on a branch: the field writes into that folder, the branch opens */
	function addInto(id: number) {
		target = id;
		if (folded.includes(id)) fold(id);
		field?.focus();
	}
	const folder = $derived(target === null ? null : (data?.folders.find((f) => f.id === target) ?? null));
	const countOf = (id: number) => data?.links.filter((l) => l.folderId === id).length ?? 0;
	const inFolder = (id: number | null) => (data?.links ?? []).filter((l) => l.folderId === id);
	const loose = $derived(inFolder(null));
	const nq = (x: string) => x.toLocaleLowerCase('ru').replace(/ё/g, 'е');
	const domain = (url: string) => {
		if (url.startsWith('mailto:')) return url.slice(7);
		try {
			return new URL(url).hostname.replace(/^www\./, '');
		} catch {
			return url;
		}
	};
	const found = $derived.by(() => {
		const q = nq(query.trim());
		if (!q) return null;
		return (data?.links ?? []).filter((l) => nq(l.title).includes(q) || nq(domain(l.url)).includes(q));
	});

	async function add() {
		const text = draft.trim();
		if (!text) return;
		const j = await post({ action: 'add', text, folderId: folder?.id ?? null });
		if (!j) return;
		draft = '';
		const n = j.added as number;
		say(`${n > 1 ? `Добавлено: ${n}` : 'Добавлено'}${folder ? ` в «${folder.name}»` : ''}`);
	}

	// ── a link's sheet: title, address, folder, delete ──
	let editing = $state<LinkView | null>(null);
	let eTitle = $state('');
	let eUrl = $state('');
	let eFolder = $state<number | null>(null);
	function openLink(l: LinkView) {
		editing = l;
		eTitle = l.title;
		eUrl = l.url;
		eFolder = l.folderId;
	}
	/** a folder tapped in the sheet: the link moves there and the sheet closes (with any other change) */
	function moveTo(id: number | null) {
		eFolder = id;
		void closeLink();
	}
	async function closeLink() {
		const l = editing;
		editing = null;
		if (!l) return;
		const body: Record<string, unknown> = { action: 'edit', id: l.id };
		if (eTitle.trim() !== l.title) body.title = eTitle;
		if (eUrl.trim() !== l.url) body.url = eUrl.trim();
		if (eFolder !== l.folderId) body.folderId = eFolder;
		if (Object.keys(body).length === 2) return;
		if ((await post(body)) && eFolder !== l.folderId) say(`Перенесено в «${data?.folders.find((f) => f.id === eFolder)?.name ?? 'Без папки'}»`);
	}
	async function removeLink() {
		const l = editing;
		editing = null;
		if (l && (await post({ action: 'delete', id: l.id }))) say('Удалено');
	}

	// ── a folder: new, rename, delete ──
	let folderForm = $state<{ id: number | null; name: string } | null>(null);
	async function closeFolder() {
		const f = folderForm;
		folderForm = null;
		if (!f || !f.name.trim()) return;
		if (f.id === null) {
			const j = await post({ action: 'folder', name: f.name });
			if (j) addInto((j.folder as LinkFolderView).id);
		} else if (f.name.trim() !== data?.folders.find((x) => x.id === f.id)?.name) await post({ action: 'rename', id: f.id, name: f.name });
	}
	async function removeFolder() {
		const f = folderForm;
		if (!f || f.id === null) return;
		const n = countOf(f.id);
		if (n && !confirm(`Удалить папку? ${n} ссыл${n === 1 ? 'ка останется' : 'ки останутся'} без папки.`)) return;
		folderForm = null;
		if (await post({ action: 'folderDelete', id: f.id })) {
			if (target === f.id) target = null;
			say('Папка удалена');
		}
	}
</script>

<svelte:head><title>Ссылки</title></svelte:head>

<main>
	<TopBar help="links" title="Ссылки" onAdd={() => field?.focus()} addLabel="Добавить ссылку">
		{#snippet actions()}
			{#if data?.folders.length}
				<button class="icon" aria-label={allFolded ? 'Развернуть все папки' : 'Свернуть все папки'} title={allFolded ? 'Развернуть все' : 'Свернуть все'} onclick={foldAll}
					>{#if allFolded}<ChevronsUpDown size={22} />{:else}<ChevronsDownUp size={22} />{/if}</button
				>
			{/if}
			<button class="icon" aria-label="Новая папка" title="Новая папка" onclick={() => (folderForm = { id: null, name: '' })}><FolderPlus size={22} /></button>
		{/snippet}
	</TopBar>

	<form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
		<input
			bind:this={field}
			bind:value={draft}
			type="text"
			inputmode="url"
			autocapitalize="off"
			autocomplete="off"
			enterkeyhint="done"
			placeholder={folder ? `Вставьте ссылку — в «${folder.name}»` : 'Вставьте ссылку'}
			aria-label="Новая ссылка"
		/>
		{#if draft.trim()}<button class="save" type="submit">Добавить</button>{/if}
	</form>
	{#if folder}
		<p class="into"><FolderIcon size={15} /> Добавится в «{folder.name}» <button class="clear" aria-label="Добавлять без папки" title="Без папки" onclick={() => (target = null)}><X size={16} /></button></p>
	{/if}

	{#if error}<p class="note" role="alert">{error}</p>{/if}

	{#if data}
		{#if data.links.length > 10}
			<input class="search" type="search" bind:value={query} placeholder="Найти ссылку или сайт" aria-label="Поиск по ссылкам" />
		{/if}

		{#if found}
			{#if found.length}{@render list(found, true)}{:else}<p class="note">Ничего не нашлось.</p>{/if}
		{:else if data.folders.length || loose.length}
			<!-- the tree: a branch per folder with its links, then those without a folder -->
			<ul class="tree">
				{#each data.folders as f (f.id)}
					{@const open = !folded.includes(f.id)}
					<li class="branch">
						<div class="bhead">
							<button class="bname" aria-expanded={open} onclick={() => fold(f.id)}>
								<span class="chev" class:open><ChevronRight size={16} /></span><FolderIcon size={18} /><b>{f.name}</b><span class="n">{countOf(f.id)}</span>
							</button>
							<button class="tool" aria-label="Добавить ссылку в «{f.name}»" title="Добавить сюда" onclick={() => addInto(f.id)}><Plus size={18} /></button>
							<button class="tool" aria-label="Папка «{f.name}»: переименовать или удалить" title="Папка" onclick={() => (folderForm = { id: f.id, name: f.name })}><Ellipsis size={18} /></button>
						</div>
						{#if open}
							<div class="bbody">
								{#if countOf(f.id)}{@render list(inFolder(f.id), false)}{:else}<p class="hint">Пусто — нажмите + у папки и вставьте ссылку.</p>{/if}
							</div>
						{/if}
					</li>
				{/each}
				{#if loose.length}
					{@const open = !folded.includes('none')}
					<li class="branch">
						<div class="bhead">
							<button class="bname" aria-expanded={open} onclick={() => fold('none')}>
								<span class="chev" class:open><ChevronRight size={16} /></span><span class="plain"><LinkIcon size={16} /></span><b>Без папки</b><span class="n">{loose.length}</span>
							</button>
						</div>
						{#if open}<div class="bbody">{@render list(loose, false)}</div>{/if}
					</li>
				{/if}
			</ul>
		{:else}
			<p class="note">Вставьте ссылку в поле сверху. Папки — кнопкой «Новая папка».</p>
		{/if}
	{:else if !error}
		<p class="note">Загрузка…</p>
	{/if}

	{#if toast}<p class="toast" role="status">{toast}</p>{/if}
</main>

{#snippet list(items: LinkView[], withFolder: boolean)}
	<ul class="links">
		{#each items as l (l.id)}
			{@const f = withFolder ? data?.folders.find((x) => x.id === l.folderId) : null}
			<li>
				<a class="link" href={l.url} target="_blank" rel="noopener noreferrer">
					<span class="ico"><LinkIcon size={16} /></span>
					<span class="txt"><span class="lt">{l.title}</span>{#if domain(l.url) !== l.title || f}<span class="dom">{domain(l.url) !== l.title ? domain(l.url) : ''}{#if f}{domain(l.url) !== l.title ? ' · ' : ''}{f.name}{/if}</span>{/if}</span>
				</a>
				<button class="more" aria-label="Изменить: {l.title}" title="Изменить, перенести, удалить" onclick={() => openLink(l)}><Ellipsis size={20} /></button>
			</li>
		{/each}
	</ul>
{/snippet}

{#if editing}
	<Sheet title="Ссылка" onclose={closeLink}>
		<label class="fld"><span>Название</span><input bind:value={eTitle} maxlength="200" placeholder={domain(eUrl)} /></label>
		<label class="fld"><span>Адрес</span><input bind:value={eUrl} inputmode="url" autocapitalize="off" autocomplete="off" /></label>
		<p class="lbl">Папка</p>
		<ul class="pick" role="radiogroup" aria-label="Папка">
			{#each [{ id: null, name: 'Без папки' }, ...(data?.folders ?? [])] as f (f.id ?? 'none')}
				<li>
					<button role="radio" aria-checked={eFolder === f.id} onclick={() => moveTo(f.id)}>
						<FolderIcon size={18} /><span>{f.name}</span>{#if eFolder === f.id}<Check size={18} />{/if}
					</button>
				</li>
			{/each}
		</ul>
		<button class="danger" onclick={removeLink}><Trash2 size={18} />Удалить ссылку</button>
	</Sheet>
{/if}

{#if folderForm}
	<Sheet title={folderForm.id === null ? 'Новая папка' : 'Папка'} onclose={closeFolder}>
		<label class="fld"
			><span>Название</span><input
				bind:value={folderForm.name}
				maxlength="60"
				placeholder="Например, Учёба"
				enterkeyhint="done"
				onkeydown={(e) => e.key === 'Enter' && closeFolder()}
			/></label
		>
		{#if folderForm.id !== null}<button class="danger" onclick={removeFolder}><Trash2 size={18} />Удалить папку</button>{/if}
	</Sheet>
{/if}

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.add {
		display: flex;
		gap: 8px;
		margin: 4px 0 12px;
	}
	.add input,
	.search,
	.fld input {
		flex: 1;
		min-width: 0;
		width: 100%;
		box-sizing: border-box;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.search {
		min-height: 40px;
		margin: 0 0 10px;
		border: none;
	}
	.save {
		flex: none;
		min-height: 44px;
		padding: 0 16px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.tool,
	.more {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
		border-radius: 12px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.links {
		display: grid;
		gap: 6px;
		margin-bottom: 12px;
	}
	.n {
		color: var(--muted);
		font-size: 14px;
	}
	.into {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: -4px 4px 10px;
		color: var(--muted);
		font-size: 14px;
	}
	.clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.tree {
		display: grid;
		gap: 4px;
	}
	.bhead {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.bname {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 0 4px;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.bname b {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chev {
		display: inline-flex;
		color: var(--muted);
		transition: transform 0.15s ease;
	}
	.chev.open {
		transform: rotate(90deg);
	}
	.plain {
		display: inline-flex;
		color: var(--muted);
	}
	/* a branch's links hang from a thin line under the folder, as in «Входящих» tree */
	.bbody {
		margin: 0 0 8px 11px;
		padding-left: 12px;
		border-left: 2px solid var(--line);
	}
	.bbody .links {
		margin-bottom: 0;
	}
	.hint {
		margin: 4px 0 6px;
		color: var(--muted);
		font-size: 14px;
	}
	.links li {
		display: flex;
		align-items: center;
		border-radius: 12px;
		background: var(--surface);
	}
	.link {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 52px;
		padding: 6px 0 6px 14px;
		color: var(--text);
		text-decoration: none;
	}
	.ico {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: color-mix(in srgb, var(--link) 14%, transparent);
		color: var(--link);
	}
	.txt {
		min-width: 0;
		display: grid;
	}
	.lt {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dom {
		color: var(--muted);
		font-size: 13px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.note {
		margin: 24px 8px;
		color: var(--muted);
		text-align: center;
	}
	.toast {
		position: fixed;
		left: 50%;
		bottom: calc(env(safe-area-inset-bottom) + 84px);
		transform: translateX(-50%);
		z-index: 15;
		margin: 0;
		padding: 10px 16px;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font-size: 14px;
		white-space: nowrap;
	}
	.fld {
		display: grid;
		gap: 4px;
		margin: 0 0 10px;
	}
	.fld span,
	.lbl {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
		font-weight: 600;
	}
	.pick {
		margin: 4px 0 12px;
	}
	.pick button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 46px;
		padding: 0 4px;
		border: none;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.pick button span {
		flex: 1;
	}
	.pick button[aria-checked='true'] {
		font-weight: 700;
	}
	.danger {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 0 4px;
		border: none;
		background: none;
		color: var(--muted); /* no red in the app (DECISIONS 2026-11-06) */
		font: inherit;
		cursor: pointer;
	}
</style>
