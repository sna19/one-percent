<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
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
	 */
	let data = $state<LinksData | null>(null);
	let error = $state<string | null>(null);
	let toast = $state<string | null>(null);
	let cur = $state<number | null>(null);
	let draft = $state('');
	let query = $state('');
	let field = $state<HTMLInputElement | undefined>();

	onMount(async () => {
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

	const folder = $derived(cur === null ? null : (data?.folders.find((f) => f.id === cur) ?? null));
	const countOf = (id: number) => data?.links.filter((l) => l.folderId === id).length ?? 0;
	const here = $derived((data?.links ?? []).filter((l) => l.folderId === cur));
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
		const j = await post({ action: 'add', text, folderId: cur });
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
			if (j) cur = (j.folder as LinkFolderView).id;
		} else if (f.name.trim() !== data?.folders.find((x) => x.id === f.id)?.name) await post({ action: 'rename', id: f.id, name: f.name });
	}
	async function removeFolder() {
		const f = folderForm;
		if (!f || f.id === null) return;
		const n = countOf(f.id);
		if (n && !confirm(`Удалить папку? ${n} ссыл${n === 1 ? 'ка останется' : 'ки останутся'} без папки.`)) return;
		folderForm = null;
		if (await post({ action: 'folderDelete', id: f.id })) {
			cur = null;
			say('Папка удалена');
		}
	}
</script>

<svelte:head><title>Ссылки</title></svelte:head>

<main>
	<TopBar help="links" title="Ссылки" subtitle={folder?.name ?? ''} onAdd={() => field?.focus()} addLabel="Добавить ссылку">
		{#snippet actions()}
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

	{#if error}<p class="note" role="alert">{error}</p>{/if}

	{#if data}
		{#if data.links.length > 10}
			<input class="search" type="search" bind:value={query} placeholder="Найти ссылку или сайт" aria-label="Поиск по ссылкам" />
		{/if}

		{#if found}
			{#if found.length}{@render list(found, true)}{:else}<p class="note">Ничего не нашлось.</p>{/if}
		{:else if folder}
			<div class="crumb">
				<button class="back" onclick={() => (cur = null)}><ChevronLeft size={18} />Все</button>
				<span class="name"><FolderIcon size={18} /> {folder.name}</span>
				<button class="tool" aria-label="Папка: переименовать или удалить" title="Папка" onclick={() => (folderForm = { id: folder.id, name: folder.name })}><Ellipsis size={18} /></button>
			</div>
			{#if here.length}{@render list(here, false)}{:else}<p class="note">В папке пусто. Вставьте ссылку в поле сверху.</p>{/if}
		{:else}
			{#if data.folders.length}
				<ul class="folders">
					{#each data.folders as f (f.id)}
						<li>
							<button class="frow" onclick={() => (cur = f.id)}>
								<FolderIcon size={20} /><span class="fname">{f.name}</span><span class="n">{countOf(f.id)}</span><ChevronRight size={18} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if here.length}
				{#if data.folders.length}<h2>Без папки</h2>{/if}
				{@render list(here, false)}
			{:else if !data.folders.length}
				<p class="note">Вставьте ссылку в поле сверху. Папки — кнопкой «Новая папка».</p>
			{/if}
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
					<button role="radio" aria-checked={eFolder === f.id} onclick={() => (eFolder = f.id)}>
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
	.crumb {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 10px;
	}
	.back {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 0 12px 0 6px;
		border: none;
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		cursor: pointer;
	}
	.name {
		flex: 1;
		min-width: 0;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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
	.folders,
	.links {
		display: grid;
		gap: 6px;
		margin-bottom: 12px;
	}
	.frow {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 52px;
		padding: 0 12px 0 14px;
		border: none;
		border-radius: 12px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.fname {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.n {
		color: var(--muted);
		font-size: 14px;
	}
	h2 {
		margin: 14px 4px 6px;
		color: var(--muted);
		font-size: 13px;
		font-weight: 600;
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
