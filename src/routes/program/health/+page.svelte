<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TopBar from '#lib/TopBar.svelte';
	import { backFrom } from '#lib/back.js';
	import { todayStr } from '#lib/dates.js';
	import { fmt } from '#lib/food.js';
	import { CONDITION_FLAGS, LAB, LABS, MED_FLAGS, parseMilestones, type ConditionFlag, type MedFlag, type ProgramDay } from '#lib/health.js';

	/**
	 * Spec 014 «Профиль здоровья»: the weight's milestones, which reminders apply (a medicine, what the tests found), when
	 * the next tests are, and the lab values themselves. Personal: kept only in the app's database on the NAS.
	 */
	let today = $state(todayStr());
	let data = $state<ProgramDay | null>(null);
	let error = $state<string | null>(null);
	let saved = $state(false);
	let milesText = $state('');
	let med = $state<MedFlag[]>([]);
	let cond = $state<ConditionFlag[]>([]);
	let nextLab = $state('');
	let labDate = $state(todayStr());
	let labCode = $state(LABS[0].code);
	let labValue = $state('');
	const back = $derived(backFrom(page.url.searchParams, 'program'));

	onMount(() => void load());
	function fill(d: ProgramDay) {
		data = d;
		milesText = d.health.milestones.map((m) => fmt(m, 1)).join(', ');
		med = [...d.health.medFlags];
		cond = [...d.health.conditionFlags];
		nextLab = d.health.nextLabDate ?? '';
	}
	async function load() {
		const r = await fetch(`/api/program?today=${today}`).catch(() => undefined);
		if (!r?.ok) return void (error = 'Не загрузилось: нет связи с сервером');
		fill(await r.json());
		error = null;
	}
	async function post(body: Record<string, unknown>): Promise<boolean> {
		const r = await fetch('/api/program', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ today, ...body }) }).catch(() => undefined);
		if (!r) return ((error = 'Нет связи с сервером'), false);
		if (!r.ok) return ((error = (await r.json().catch(() => null))?.message ?? 'Не получилось'), false);
		const d: ProgramDay = await r.json();
		data = d;
		error = null;
		return true;
	}
	async function saveHealth() {
		const milestones = milesText.trim() ? parseMilestones(milesText) : [];
		if (!milestones) return void (error = 'Вехи — числа от 35 до 300 через запятую');
		if (await post({ action: 'health', milestones, medFlags: med, conditionFlags: cond, nextLabDate: nextLab || null })) {
			fill(data!);
			saved = true;
			setTimeout(() => (saved = false), 1500);
		}
	}
	async function addLab() {
		if (!labValue.trim()) return;
		if (await post({ action: 'lab', date: labDate, code: labCode, value: labValue })) labValue = '';
	}
	async function delLab(id: number, label: string) {
		if (confirm(`Удалить «${label}»?`)) await post({ action: 'labDelete', id });
	}
	const toggle = <T,>(list: T[], k: T) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	const dayText = (d: string) => fmtDay.format(new Date(`${d}T00:00:00Z`)).replace(' г.', '');
	/** the values by date, newest first */
	const byDate = $derived.by(() => {
		const m = new Map<string, ProgramDay['labList']>();
		for (const l of data?.labList ?? []) m.set(l.date, [...(m.get(l.date) ?? []), l]);
		return [...m.entries()];
	});
</script>

<svelte:head><title>Профиль здоровья · 1%</title></svelte:head>

<main>
	<TopBar help="program" title="Профиль здоровья" {back} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data}
		<section class="card">
			<h2>Вехи веса</h2>
			<label class="field">
				<span>Кг по пути к цели, через запятую</span>
				<input inputmode="decimal" bind:value={milesText} placeholder="например 104, 100, 95" />
			</label>
			<small class="muted">Цель — в «<a href="/food/body?from=program">Вес и цели</a>»{data.weight.goalKg ? ` (${fmt(data.weight.goalKg, 1)} кг)` : ''}; она тоже веха.</small>
		</section>

		<section class="card">
			<h2>Лекарства</h2>
			<p class="muted small">Включают напоминания у продуктов. Названия лекарств здесь не нужны.</p>
			{#each MED_FLAGS as f (f.key)}
				<label class="check">
					<input type="checkbox" checked={med.includes(f.key)} onchange={() => (med = toggle(med, f.key))} />
					<span><b>{f.label}</b><small class="muted">{f.hint}</small></span>
				</label>
			{/each}
		</section>

		<section class="card">
			<h2>Что показали анализы</h2>
			{#each CONDITION_FLAGS as f (f.key)}
				<label class="check">
					<input type="checkbox" checked={cond.includes(f.key)} onchange={() => (cond = toggle(cond, f.key))} />
					<span><b>{f.label}</b><small class="muted">{f.hint}</small></span>
				</label>
			{/each}
			<label class="field">
				<span>Следующая проверка</span>
				<input type="date" bind:value={nextLab} />
			</label>
		</section>

		<button class="primary" onclick={saveHealth}>{saved ? 'Сохранено' : 'Сохранить'}</button>

		<section class="card labs">
			<h2>Анализы</h2>
			<div class="add">
				<label class="field"><span>Дата</span><input type="date" bind:value={labDate} /></label>
				<label class="field"
					><span>Анализ</span>
					<select bind:value={labCode}>
						{#each LABS as l (l.code)}<option value={l.code}>{l.label}</option>{/each}
					</select>
				</label>
				<label class="field"
					><span>Значение, {LAB[labCode].unit}</span>
					<input inputmode="decimal" bind:value={labValue} onkeydown={(e) => e.key === 'Enter' && addLab()} />
				</label>
				<button class="primary" disabled={!labValue.trim()} onclick={addLab}>Добавить</button>
			</div>
			{#each byDate as [date, list] (date)}
				<h3>{dayText(date)}</h3>
				<ul class="list">
					{#each list as l (l.id)}
						<li>
							<span>{LAB[l.code]?.label ?? l.code}</span>
							<span class="num"><b>{fmt(l.value, LAB[l.code]?.d ?? 1)}</b> <small class="muted">{l.unit}</small></span>
							<button class="del" aria-label="Удалить {LAB[l.code]?.label ?? l.code} за {dayText(date)}" onclick={() => delLab(l.id, LAB[l.code]?.label ?? l.code)}><Trash2 size={18} /></button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="muted small">Пока пусто. Значения видны на экране «Программа» вместе с прошлыми.</p>
			{/each}
		</section>
		<p class="muted small center">Эти данные хранятся только в базе приложения. Что значат цифры — решает врач.</p>
	{:else if !error}
		<p class="muted center">Загрузка…</p>
	{/if}
</main>

<style>
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0 16px 16px;
	}
	.card {
		margin: 0 0 12px;
		padding: 12px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 0 0 8px;
		font-size: 17px;
	}
	h3 {
		margin: 14px 0 4px;
		font-size: 14px;
		color: var(--muted);
		font-weight: 600;
	}
	a {
		color: var(--link);
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 13px;
	}
	.center {
		text-align: center;
		margin: 16px 0;
	}
	.err {
		font-weight: 600;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.field {
		display: grid;
		gap: 4px;
		margin: 8px 0;
	}
	.field span {
		font-size: 13px;
		color: var(--muted);
	}
	input:not([type='checkbox']),
	select {
		width: 100%;
		box-sizing: border-box;
		min-height: 44px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.check {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		padding: 8px 0;
		border-top: 1px solid var(--line);
		cursor: pointer;
	}
	.check input {
		flex: none;
		width: 22px;
		height: 22px;
		margin: 1px 0 0;
		accent-color: var(--text);
	}
	.check span {
		display: grid;
		gap: 2px;
	}
	.check small {
		font-size: 13px;
	}
	.primary {
		display: block;
		width: 100%;
		min-height: 48px;
		margin: 0 0 12px;
		border: none;
		border-radius: 12px;
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.primary:disabled {
		opacity: 0.45;
	}
	.add {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0 10px;
	}
	.add .field:nth-child(2) {
		grid-column: span 1;
	}
	.add .primary {
		grid-column: 1 / -1;
		margin: 4px 0 0;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.list li {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		border-top: 1px solid var(--line);
	}
	.list li > span:first-child {
		flex: 1;
	}
	.del {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
</style>
