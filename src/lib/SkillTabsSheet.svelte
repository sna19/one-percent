<script lang="ts">
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Plus from '@lucide/svelte/icons/plus';
	import Sheet from './Sheet.svelte';
	import { sortable } from './sortable.js';
	import { colorOf } from './palette.js';
	import { ALL_TAB_LABEL, REST_TAB } from './today.js';
	import type { SkillTab } from './types.js';

	/**
	 * 9.12.2026 — the tabs of «Навыки»: add, rename, drag, delete; and which goal is in which tab. A goal in no tab is
	 * in «Остальное». Every change is saved at once. 19.12.2026: the screen opens on the tab last left, «🌐» (all) is
	 * always first; the handle is on the right, as on the skill cards.
	 */
	interface Props {
		tabs: SkillTab[];
		goals: { id: number; title: string; color: string; tabId: number | null }[];
		onclose: () => void;
		/** after a change: the screen reloads its week */
		onchanged: () => void;
	}
	let { tabs, goals, onclose, onchanged }: Props = $props();

	let list = $state<SkillTab[]>([]);
	let where = $state<Record<number, number>>({});
	$effect.pre(() => {
		list = tabs.map((t) => ({ ...t }));
		where = Object.fromEntries(goals.map((g) => [g.id, g.tabId ?? REST_TAB]));
	});
	let preview = $state<number[] | null>(null);
	const shown = $derived(preview ? preview.map((id) => list.find((t) => t.id === id)!).filter(Boolean) : list);
	let fresh = $state('');
	let problem = $state<string | null>(null);

	async function call(body: Record<string, unknown>): Promise<boolean> {
		problem = null;
		const r = await fetch('/api/skill-tabs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
		const j = await r?.json().catch(() => null);
		if (!r?.ok) {
			problem = j?.message ?? 'Не сохранилось: нет связи с сервером';
			return false;
		}
		if (j?.tabs) list = j.tabs;
		onchanged();
		return true;
	}
	async function add(e: SubmitEvent) {
		e.preventDefault();
		const name = fresh.trim();
		if (!name) return;
		if (await call({ action: 'create', name })) fresh = '';
	}
	function rename(t: SkillTab, name: string) {
		if (name.trim() && name.trim() !== t.name) call({ action: 'rename', id: t.id, name });
	}
	function remove(t: SkillTab) {
		const n = goals.filter((g) => where[g.id] === t.id).length;
		if (!confirm(n ? `Убрать вкладку «${t.name}»? Её цели (${n}) перейдут в «Остальное».` : `Убрать вкладку «${t.name}»?`)) return;
		for (const g of goals) if (where[g.id] === t.id) where[g.id] = REST_TAB;
		call({ action: 'delete', id: t.id });
	}
	function move(goalId: number, tabId: number) {
		where[goalId] = tabId;
		call({ action: 'goal', goalId, tabId: tabId === REST_TAB ? null : tabId });
	}
	const sections = $derived([...list, { id: REST_TAB, name: 'Остальное' }].map((t) => ({ ...t, goals: goals.filter((g) => where[g.id] === t.id) })).filter((s) => s.id !== REST_TAB || s.goals.length));
</script>

<Sheet title="Вкладки навыков" {onclose} tall>
	<p class="hint">Порядок — за ⋮⋮ справа; в нём же навыки идут во вкладке {ALL_TAB_LABEL} (все). «Навыки» открываются там, где вы остановились.</p>
	<ul
		class="tabs"
		use:sortable={{
			preview: (ids) => (preview = ids),
			drop: (ids) => {
				list = ids.map((id) => list.find((t) => t.id === id)!);
				call({ action: 'order', ids });
			}
		}}
	>
		{#each shown as t (t.id)}
			<li data-id={t.id}>
				<input value={t.name} aria-label="Название вкладки" maxlength="40" onchange={(e) => rename(t, e.currentTarget.value)} />
				<button class="icon" aria-label="Убрать вкладку «{t.name}»" title="Убрать" onclick={() => remove(t)}><Trash2 size={20} /></button>
				<span class="handle" data-handle aria-label="Перетащить «{t.name}»" title="Перетащить"><GripVertical size={20} /></span>
			</li>
		{/each}
	</ul>
	<form class="add" onsubmit={add}>
		<input bind:value={fresh} placeholder="Новая вкладка" aria-label="Название новой вкладки" maxlength="40" />
		<button class="icon" type="submit" aria-label="Добавить вкладку" title="Добавить" disabled={!fresh.trim()}><Plus size={22} /></button>
	</form>
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

	<h3>Цели во вкладках</h3>
	<p class="hint">Выберите для цели вкладку — её навыки будут там.</p>
	{#each sections as s (s.id)}
		<p class="sec">{s.name} · {s.goals.length}</p>
		{#if s.goals.length}
			<ul class="goals">
				{#each s.goals as g (g.id)}
					<li>
						<span class="dot" style:background={colorOf(g.color).dark}></span>
						<span class="gt">{g.title}</span>
						<select aria-label="Вкладка цели «{g.title}»" value={where[g.id]} onchange={(e) => move(g.id, Number(e.currentTarget.value))}>
							{#each list as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
							<option value={REST_TAB}>Остальное</option>
						</select>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="none">Пока пусто</p>
		{/if}
	{/each}
</Sheet>

<style>
	.hint,
	.none {
		margin: 4px 0 10px;
		color: var(--muted);
		font-size: 14px;
	}
	.tabs,
	.goals {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.tabs li,
	.goals li,
	.add {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		border-bottom: 1px solid var(--line);
	}
	.handle {
		display: grid;
		place-items: center;
		width: 36px;
		height: 44px;
		color: var(--muted);
		touch-action: none;
		cursor: grab;
	}
	.tabs input,
	.add input {
		flex: 1;
		min-width: 0;
		font: inherit;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
	}
	.icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--muted);
		border-radius: 10px;
	}
	.icon:disabled {
		opacity: 0.4;
	}
	.add {
		border-bottom: 0;
		padding-inline-start: 44px;
	}
	h3 {
		margin: 22px 0 0;
		font-size: 17px;
	}
	.sec {
		margin: 14px 0 2px;
		font-size: 13px;
		font-weight: 600;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}
	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.gt {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	select {
		max-width: 46%;
		font: inherit;
		font-size: 15px;
		padding: 6px 8px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		color: var(--text);
	}
	.problem {
		color: var(--text);
		font-size: 14px;
	}
</style>
