<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import TopBar from '#lib/TopBar.svelte';
	import { backFrom } from '#lib/back.js';
	import { KIND_LABEL, thresholdLabel, type Factor, type FactorKind, type FactorValue } from '#lib/pressure.js';

	/**
	 * «Факторы давления» (owner 7.12.2026): «все эти категории можно определять в Настройках. Добавлять, удалять,
	 * определять границы и вид замера». A factor: its name, its kind (a number, a scale of levels, yes/no), when a day
	 * counts as «with it», how many days after it still acts, and whether it is on the chart by default. A deleted
	 * factor keeps its history and can come back. The form asks for a name and a kind; the rest has a default.
	 */
	let factors = $state<Factor[]>([]);
	let values = $state<FactorValue[]>([]);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let busy = $state(false);
	const active = $derived(factors.filter((f) => !f.archivedAt));
	const archived = $derived(factors.filter((f) => f.archivedAt));
	const used = $derived(new Set(values.map((v) => v.factorId)));
	const back = $derived(page.url.searchParams.get('from') ? backFrom(page.url.searchParams, 'settings') : { label: 'Настройки', href: '/settings' });

	interface Draft {
		id: number | null;
		name: string;
		kind: FactorKind;
		unit: string;
		min: string;
		max: string;
		step: string;
		levels: string;
		direction: 'above' | 'below';
		threshold: string;
		lagDays: number;
		onChart: boolean;
	}
	let draft = $state<Draft | null>(null);
	let range = $state(false);
	const num = (s: string) => Number(s.trim().replace(',', '.'));
	const str = (n: number) => String(n).replace('.', ',');
	const levelList = $derived(draft ? draft.levels.split(',').map((x) => x.trim()).filter(Boolean) : []);

	onMount(async () => {
		const r = await fetch('/api/pressure').catch(() => undefined);
		if (!r?.ok) return (error = 'Не загрузилось: нет связи с сервером');
		take(await r.json());
		loaded = true;
		if (page.url.searchParams.get('new')) add();
	});
	function take(j: { factors: Factor[]; values: FactorValue[] }) {
		factors = j.factors;
		values = j.values;
	}
	async function post(body: Record<string, unknown>): Promise<boolean> {
		busy = true;
		error = null;
		try {
			const r = await fetch('/api/pressure', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			const j = await r.json().catch(() => null);
			if (!r.ok) return ((error = j?.message ?? 'Не сохранилось'), false);
			take(j);
			return true;
		} catch {
			error = 'Не сохранилось: нет связи с сервером';
			return false;
		} finally {
			busy = false;
		}
	}

	/** the factor edited is the weight shared with «Питание»: its kind and range are not his to change */
	const shared = $derived(draft?.id != null && factors.find((x) => x.id === draft!.id)?.source === 'weight');
	function edit(f: Factor) {
		range = false;
		draft = {
			id: f.id,
			name: f.name,
			kind: f.kind,
			unit: f.unit,
			min: str(f.min),
			max: str(f.max),
			step: str(f.step),
			levels: (f.levels ?? []).join(', '),
			direction: f.direction,
			threshold: str(f.threshold),
			lagDays: f.lagDays,
			onChart: f.onChart
		};
	}
	function add() {
		range = false;
		draft = { id: null, name: '', kind: 'yesno', unit: '', min: '0', max: '10', step: '1', levels: 'нет, немного, сильно', direction: 'above', threshold: '1', lagDays: 0, onChart: true };
	}
	/** a new kind starts from its usual border */
	function setKind(k: FactorKind) {
		if (!draft) return;
		draft.kind = k;
		draft.direction = 'above';
		draft.threshold = '1';
	}
	async function save() {
		if (!draft) return;
		const d = draft;
		const ok = await post({
			action: 'factor',
			id: d.id ?? undefined,
			name: d.name,
			kind: d.kind,
			unit: d.unit,
			min: num(d.min),
			max: num(d.max),
			step: num(d.step),
			levels: levelList,
			direction: d.direction,
			threshold: d.kind === 'scale' ? Math.min(num(d.threshold), levelList.length - 1) : num(d.threshold),
			lagDays: d.lagDays,
			onChart: d.onChart
		});
		if (ok) draft = null;
	}
	async function remove(f: Factor) {
		if (!confirm(`Удалить «${f.name}»? Отметки останутся, фактор можно вернуть.`)) return;
		if (await post({ action: 'archive', id: f.id, on: true })) draft = null;
	}
	function move(i: number, by: number) {
		const ids = active.map((f) => f.id);
		[ids[i], ids[i + by]] = [ids[i + by], ids[i]];
		post({ action: 'order', ids: [...ids, ...archived.map((f) => f.id)] });
	}
	const summaryOf = (f: Factor) =>
		[
			f.source === 'weight' ? 'кг, общий с «Питанием»' : f.source === 'salt' ? 'да / нет, и сам — по «Питанию»' : f.kind === 'number' ? `${KIND_LABEL.number}, ${str(f.min)}–${str(f.max)}${f.unit ? ` ${f.unit}` : ''}` : f.kind === 'scale' ? `${KIND_LABEL.scale}, ${f.levels?.length ?? 0} ур.` : KIND_LABEL.yesno,
			`с ним: ${thresholdLabel(f)}${f.lagDays ? ` и ${f.lagDays} дн. после` : ''}`,
			f.onChart ? 'на графике' : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

<svelte:head><title>Факторы давления · 1%</title></svelte:head>

{#snippet form(d: Draft)}
	<form
		class="form"
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		<label class="field">
			<span>Название</span>
			<!-- svelte-ignore a11y_autofocus -->
			<input bind:value={d.name} maxlength="40" placeholder="Например: Смена, Соль, Тренировка" autofocus={d.id === null} required />
		</label>
		<div class="field">
			<span>Вид замера</span>
			{#if shared}
				<p class="muted">Вес в кг — общий с «Питанием»: одно взвешивание в день, записать можно здесь или там, на обоих графиках одно и то же.</p>
			{:else if d.id !== null && used.has(d.id)}
				<p class="muted">{KIND_LABEL[d.kind]} — у фактора уже есть отметки, вид не меняется.</p>
			{:else}
				<div class="seg" role="radiogroup" aria-label="Вид замера">
					{#each ['yesno', 'number', 'scale'] as const as k (k)}
						<button type="button" role="radio" aria-checked={d.kind === k} class:on={d.kind === k} onclick={() => setKind(k)}>{KIND_LABEL[k]}</button>
					{/each}
				</div>
			{/if}
		</div>

		{#if d.kind === 'number'}
			<div class="field">
				<span>С ним — когда</span>
				<div class="row">
					<div class="seg grow" role="radiogroup" aria-label="Граница">
						<button type="button" role="radio" aria-checked={d.direction === 'above'} class:on={d.direction === 'above'} onclick={() => (d.direction = 'above')}>не меньше</button>
						<button type="button" role="radio" aria-checked={d.direction === 'below'} class:on={d.direction === 'below'} onclick={() => (d.direction = 'below')}>меньше</button>
					</div>
					<input class="n" inputmode="decimal" bind:value={d.threshold} aria-label="Граница" />
					<span class="muted">{d.unit}</span>
				</div>
			</div>
			{#if !shared}
			<button type="button" class="fold" aria-expanded={range} onclick={() => (range = !range)}>
				<ChevronDown size={16} class={range ? 'up' : ''} />Диапазон и шаг: {d.min}–{d.max}{d.unit ? ` ${d.unit}` : ''}, шаг {d.step}
			</button>
			{#if range}
				<div class="grid4">
					<label class="field"><span>От</span><input inputmode="decimal" bind:value={d.min} /></label>
					<label class="field"><span>До</span><input inputmode="decimal" bind:value={d.max} /></label>
					<label class="field"><span>Шаг</span><input inputmode="decimal" bind:value={d.step} /></label>
					<label class="field"><span>Единица</span><input bind:value={d.unit} maxlength="10" placeholder="ч, чаш" /></label>
				</div>
			{/if}
			{/if}
		{:else if d.kind === 'scale'}
			<label class="field">
				<span>Уровни, через запятую — от слабого к сильному</span>
				<input bind:value={d.levels} maxlength="140" />
			</label>
			{#if levelList.length >= 2}
				<div class="field">
					<span>С ним — от уровня</span>
					<div class="seg" role="radiogroup" aria-label="С ним — от уровня">
						{#each levelList as l, i (i)}
							{#if i > 0}
								<button type="button" role="radio" aria-checked={num(d.threshold) === i} class:on={num(d.threshold) === i} onclick={() => (d.threshold = String(i))}>{l}</button>
							{/if}
						{/each}
					</div>
				</div>
			{/if}
		{/if}

		<div class="field">
			<span>Действует и дни после</span>
			<div class="row">
				<span class="stepper">
					<button type="button" aria-label="Меньше дней" disabled={d.lagDays <= 0} onclick={() => d.lagDays--}><Minus size={16} /></button>
					<b class="num">{d.lagDays}</b>
					<button type="button" aria-label="Больше дней" disabled={d.lagDays >= 14} onclick={() => d.lagDays++}><Plus size={16} /></button>
				</span>
				<span class="muted small">{d.lagDays ? `день отметки и ещё ${d.lagDays} дн.` : 'только в день отметки'}</span>
			</div>
		</div>
		<label class="check">
			<input type="checkbox" bind:checked={d.onChart} />
			<span>Показывать на графике <small class="muted">— сразу, при открытии «Давления»</small></span>
		</label>

		<div class="actions">
			<button class="primary" type="submit" disabled={busy || !d.name.trim()}>Сохранить</button>
			<button type="button" class="ghost" onclick={() => (draft = null)}>Отмена</button>
			{#if d.id !== null}
				{@const f = factors.find((x) => x.id === d.id)}
				{#if f}<button type="button" class="ghost del" onclick={() => remove(f)}><Trash2 size={16} />Удалить</button>{/if}
			{/if}
		</div>
	</form>
{/snippet}

<main>
	<TopBar help="pressure-factors" title="Факторы давления" subtitle="Что сравнивать с давлением" {back} />
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if loaded}
		<section class="card">
			<ul class="list">
				{#each active as f, i (f.id)}
					<li>
						{#if draft?.id === f.id}
							{@render form(draft)}
						{:else}
							<div class="item">
								<button class="open" onclick={() => edit(f)}>
									<b>{f.name}</b>
									<small>{summaryOf(f)}</small>
								</button>
								<button class="ib" aria-label="{f.name}: выше" title="Выше" disabled={i === 0 || busy} onclick={() => move(i, -1)}><ArrowUp size={18} /></button>
								<button class="ib" aria-label="{f.name}: ниже" title="Ниже" disabled={i === active.length - 1 || busy} onclick={() => move(i, 1)}><ArrowDown size={18} /></button>
							</div>
						{/if}
					</li>
				{/each}
				{#if draft && draft.id === null}
					<li>{@render form(draft)}</li>
				{/if}
			</ul>
			{#if !draft || draft.id !== null}
				<button class="plain" onclick={add}><Plus size={16} />Фактор</button>
			{/if}
		</section>
		<p class="muted small note">Порядок здесь — порядок в «Как прошёл день» и под графиком.</p>

		{#if archived.length}
			<section class="card">
				<h2>Удалённые</h2>
				<ul class="list">
					{#each archived as f (f.id)}
						<li class="item">
							<span class="open static"><b>{f.name}</b><small>{summaryOf(f)}</small></span>
							<button class="ib" aria-label="Вернуть «{f.name}»" title="Вернуть" disabled={busy} onclick={() => post({ action: 'archive', id: f.id, on: false })}><RotateCcw size={18} /></button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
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
		padding: 6px 14px;
		border-radius: 14px;
		background: var(--surface);
	}
	h2 {
		margin: 8px 0 2px;
		font-size: 15px;
	}
	.err {
		font-weight: 600;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 12px;
	}
	.note {
		margin: -4px 4px 14px;
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.list {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.list > li + li {
		border-top: 1px solid var(--line);
	}
	.item {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.open {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 1px;
		min-height: 52px;
		padding: 6px 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.open.static {
		cursor: default;
		align-content: center;
	}
	.open small {
		font-size: 12px;
		color: var(--muted);
	}
	.ib {
		flex: none;
		width: 40px;
		height: 40px;
		display: inline-grid;
		place-items: center;
		border: none;
		border-radius: 10px;
		background: none;
		color: var(--muted);
		cursor: pointer;
	}
	.ib:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.plain {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 15px;
		cursor: pointer;
	}
	.form {
		display: grid;
		gap: 12px;
		padding: 10px 0 12px;
	}
	.field {
		display: grid;
		gap: 4px;
		min-width: 0;
	}
	.field > span {
		font-size: 12px;
		color: var(--muted);
	}
	.field p {
		margin: 0;
		font-size: 14px;
	}
	input:not([type='checkbox']) {
		box-sizing: border-box;
		width: 100%;
		min-height: 40px;
		padding: 0 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.grow {
		flex: 1 1 220px;
	}
	input.n {
		width: 72px;
		text-align: center;
	}
	.seg {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 10px;
		background: var(--bg);
	}
	.seg button {
		flex: 1;
		min-width: 0;
		min-height: 36px;
		padding: 0 6px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		font-weight: 700;
		box-shadow: 0 0 0 1px var(--line);
	}
	.fold {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 32px;
		padding: 0;
		border: none;
		background: none;
		color: var(--muted);
		font: inherit;
		font-size: 13px;
		cursor: pointer;
	}
	.fold :global(.up) {
		transform: rotate(180deg);
	}
	.grid4 {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
	}
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}
	.stepper b {
		min-width: 1.5em;
		text-align: center;
		font-size: 17px;
	}
	.stepper button {
		width: 40px;
		height: 40px;
		display: inline-grid;
		place-items: center;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: none;
		color: var(--text);
		cursor: pointer;
	}
	.stepper button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 40px;
		font-size: 15px;
	}
	.check input {
		width: 20px;
		height: 20px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.actions button {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 40px;
		padding: 0 14px;
		border-radius: 10px;
		font: inherit;
		font-size: 15px;
		cursor: pointer;
	}
	.primary {
		border: none;
		background: var(--text);
		color: var(--bg);
		font-weight: 600;
	}
	.primary:disabled {
		opacity: 0.4;
	}
	.ghost {
		border: 1px solid var(--line);
		background: none;
		color: var(--text);
	}
	.del {
		margin-left: auto;
	}
	@media (max-width: 380px) {
		.grid4 {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
