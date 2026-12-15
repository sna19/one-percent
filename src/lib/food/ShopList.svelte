<script lang="ts">
	import { onMount } from 'svelte';
	import Square from '@lucide/svelte/icons/square';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import Star from '@lucide/svelte/icons/star';
	import X from '@lucide/svelte/icons/x';
	import Share from '@lucide/svelte/icons/share';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import House from '@lucide/svelte/icons/house';
	import { isoRuns } from '#lib/food.js';
	import { appNum } from '#lib/appSettings.svelte.js';
	import { LINE, reasonOf, STOP, type FoodTag } from '#lib/redlines.js';
	import { LABEL_RULES, SHOP, type ShopPlan, type ShopRow } from './mentor.js';
	import { addDays, type DateStr } from '#lib/dates.js';

	/**
	 * «Купить» (owner 11.12.2026: «из того, что я кушаю, собери мне более полезный и полный список продуктов, раздели на
	 * разделы… в соответствии с картиной мира, историей и необходимостью»): his own foods, what the last two weeks lacked
	 * and the doctor's list, by the supermarket's sections with the Hebrew of the signs; what he eats that the doctor
	 * would swap — «Заменить»; what not to take. A tap ticks a thing off (kept on the phone until «Снять отметки»);
	 * «Отправить» gives the list as text — to a note, a message, the other one going to the shop.
	 */
	interface Props {
		today: DateStr;
	}
	let { today }: Props = $props();

	let plan = $state<ShopPlan | null>(null);
	let failed = $state(false);
	const KEY = 'food.shop';
	const HOME = 'food.shop.home';
	let got = $state<string[]>([]);
	/** Spec 015, step 5: «есть дома» — the plan's food not to buy this time (kept on the phone, as the ticks) */
	let home = $state<string[]>([]);
	onMount(async () => {
		try {
			got = JSON.parse(localStorage.getItem(KEY) ?? '[]');
			home = JSON.parse(localStorage.getItem(HOME) ?? '[]');
		} catch {
			got = [];
			home = [];
		}
		const r = await fetch(`/api/food/shop?today=${today}`).catch(() => undefined);
		failed = !r?.ok;
		plan = r?.ok ? await r.json() : null;
	});
	function tick(key: string) {
		got = got.includes(key) ? got.filter((x) => x !== key) : [...got, key];
		localStorage.setItem(KEY, JSON.stringify(got));
	}
	function atHome(key: string) {
		home = home.includes(key) ? home.filter((x) => x !== key) : [...home, key];
		localStorage.setItem(HOME, JSON.stringify(home));
	}
	function clear() {
		got = [];
		home = [];
		localStorage.removeItem(KEY);
		localStorage.removeItem(HOME);
	}
	const avoid = SHOP.find((s) => s.avoid)?.items ?? [];
	const KIND = { plan: 'план', mine: 'ваше', need: 'добавить', base: 'врач' } as const;
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' });
	const dayText = (d: DateStr) => fmtDay.format(new Date(`${d}T00:00:00Z`));
	const WD = ['воскресенья', 'понедельника', 'вторника', 'среды', 'четверга', 'пятницы', 'субботы'];
	const wdOf = (d: DateStr) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];
	/** «для: Омлет…; Шакшука и ещё 2» */
	const forDishes = (ds: string[]) => (ds.length > 2 ? `${ds.slice(0, 2).join('; ')} и ещё ${ds.length - 2}` : ds.join('; '));
	/** ⛔ and the reason, written out: in a list there is nothing to tap for it */
	const lineText = (lines: FoodTag[] | undefined) => (lines ?? []).map((t) => `${STOP} ${reasonOf(LINE[t]!, appNum)}`).join(' ');

	/** the list as text: what is not yet ticked, by section, with the Hebrew for the shelf */
	function asText(p: ShopPlan): string {
		const lines: string[] = [`Покупки · ${today.slice(8)}.${today.slice(5, 7)}`];
		for (const s of p.shelves) {
			const rows = s.rows.filter((r) => !got.includes(r.key) && !home.includes(r.key));
			if (!rows.length) continue;
			lines.push('', `${s.title} · ${s.he}`, ...rows.map((r) => `— ${r.name}${r.he ? ` (${r.he})` : ''}${r.plan ? ` — ${r.plan.amount}` : ''}`));
		}
		const sw = p.swaps.filter((w) => !got.includes(`s:${w.name}`));
		if (sw.length) lines.push('', 'Вместо', ...sw.map((w) => `— ${w.to} (вместо: ${w.name})`));
		return lines.join('\n');
	}
	let sent = $state<string | null>(null);
	async function send() {
		if (!plan) return;
		const text = asText(plan);
		try {
			if (navigator.share) await navigator.share({ text });
			else {
				await navigator.clipboard.writeText(text);
				sent = 'Список скопирован';
			}
		} catch {
			/* the share sheet was closed */
		}
	}
</script>

{#snippet item(r: ShopRow)}
	{@const on = got.includes(r.key)}
	{@const away = home.includes(r.key)}
	<li>
		<button class="row" class:on class:away onclick={() => tick(r.key)} aria-pressed={on}>
			<span class="box" aria-hidden="true">{#if on}<SquareCheck size={20} />{:else}<Square size={20} />{/if}</span>
			<span class="txt">
				<b>{#if r.star}<Star size={13} class="star" aria-label="избранное" />{' '}{/if}{r.name}</b>
				{#if r.he}<bdi class="he">{r.he}</bdi>{/if}
				{#if r.plan}
					<small class="amt">{away ? 'есть дома' : r.plan.amount} · для: {forDishes(r.plan.dishes)}</small>
					{#if r.plan.look}<small>{isoRuns(r.plan.look)}</small>{/if}
				{/if}
				{#if r.kind !== 'plan'}<small>{isoRuns(r.why ? `${KIND[r.kind]} · ${r.why}` : KIND[r.kind])}</small>{/if}
				{#if r.lines?.length}<small class="line">{lineText(r.lines)}</small>{/if}
			</span>
		</button>
		{#if r.plan}
			<button class="home" class:at={away} aria-pressed={away} onclick={() => atHome(r.key)} aria-label="Есть дома: {r.name}" title="Есть дома"><House size={20} /></button>
		{/if}
	</li>
{/snippet}

{#if failed}
	<p class="lead">Список не загрузился: нет связи с сервером.</p>
{:else if !plan}
	<p class="lead">Собираю список…</p>
{:else}
	<p class="lead">
		{#if plan.logged}Из ваших записей за {plan.window} дней ({plan.logged} дн. записано), того, чего не хватало за 2 недели, и списка врача.{:else}Записей за {plan.window} дней нет — пока это список врача. Записывайте еду: список станет вашим.{/if}
	</p>
	{#if plan.planWindow}
		{@const w = plan.planWindow}
		<p class="lead">
			<b>Программа:</b> {dayText(w.from)} — {dayText(w.to)}, до закупки {wdOf(addDays(w.to, 1))}{#if w.freshTo < w.to}; овощи, фрукты и рыба — до {wdOf(addDays(w.freshTo, 1))}{/if}. Что уже есть —
			<House size={13} class="inl" /> «есть дома».
		</p>
	{/if}
	{#if plan.gaps.length}
		<p class="gaps"><b>Не хватало:</b> {plan.gaps.map((g) => g.text).join(' · ')}</p>
	{/if}
	<div class="acts">
		<button class="send" onclick={send}><Share size={16} /> Отправить список</button>
		{#if got.length || home.length}<button class="clear" onclick={clear}>Снять отметки</button>{/if}
	</div>
	{#if sent}<p class="lead" role="status">{sent}</p>{/if}

	{#each plan.shelves as s (s.key)}
		<h4>{s.title} <bdi class="he">{s.he}</bdi></h4>
		<ul>
			{#each s.rows as r (r.key)}
				{@render item(r)}
			{/each}
		</ul>
	{/each}

	{#if plan.swaps.length}
		<h4>Заменить</h4>
		<p class="lead">Вы это едите, а врач советует другое или это красная линия {STOP}. Отметьте, если купили замену.</p>
		<ul>
			{#each plan.swaps as w (w.name)}
				{@const key = `s:${w.name}`}
				{@const on = got.includes(key)}
				<li>
					<button class="row" class:on onclick={() => tick(key)} aria-pressed={on}>
						<span class="box" aria-hidden="true">{#if on}<SquareCheck size={20} />{:else}<Square size={20} />{/if}</span>
						<span class="txt">
							<span class="sw"><s>{w.name}</s> <ArrowRight size={13} /> <b>{w.to}</b></span>
							<small>{isoRuns(w.why)} · ели {w.days} дн.</small>
							{#if w.lines?.length}<small class="line">{lineText(w.lines)}</small>{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	<h4 class="avoid">Не брать</h4>
	<ul>
		{#each avoid as i (i.name)}
			<li>
				<span class="no" aria-hidden="true"><X size={18} /></span>
				<span class="txt"><b>{i.name}</b> <bdi class="he">{i.he}</bdi>{#if i.why}<small>{isoRuns(i.why)}</small>{/if}</span>
			</li>
		{/each}
	</ul>

	<h4>Этикетка</h4>
	<ul class="rules">
		{#each LABEL_RULES as t (t)}<li>{isoRuns(t)}</li>{/each}
	</ul>
{/if}

<style>
	.lead {
		margin: 4px 0 0;
		font-size: 13px;
		color: var(--muted);
	}
	h4 {
		margin: 14px 0 2px;
		font-size: 14px;
	}
	h4.avoid {
		color: #d6453d;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		border-bottom: 1px solid var(--line);
	}
	li:last-child {
		border-bottom: none;
	}
	.row {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		width: 100%;
		min-height: 44px;
		padding: 8px 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.box {
		flex: none;
		color: var(--link);
	}
	.no {
		flex: none;
		padding: 8px 0;
		color: #d6453d;
	}
	.txt {
		display: grid;
		gap: 1px;
		padding: 8px 0;
		font-size: 14px;
	}
	.row .txt {
		padding: 0;
	}
	.on .txt {
		color: var(--muted);
		text-decoration: line-through;
	}
	.on .sw s {
		text-decoration: none;
	}
	.he {
		justify-self: start;
		font-size: 13px;
		color: var(--muted);
	}
	small {
		font-size: 12px;
		color: var(--muted);
	}
	small.line {
		color: var(--text);
	}
	.gaps {
		margin: 6px 0 0;
		font-size: 13px;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
	}
	.send {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface, none);
		color: var(--text);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
	h4 .he {
		font-weight: normal;
	}
	.sw {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}
	.sw s {
		color: var(--muted);
	}
	.txt :global(.star) {
		color: #e0a100;
		fill: currentColor;
		vertical-align: -1px;
	}
	.home {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
		background: none;
		color: var(--muted);
		opacity: 0.5;
		cursor: pointer;
	}
	.home.at {
		color: var(--text);
		opacity: 1;
	}
	.away .txt {
		color: var(--muted);
	}
	small.amt {
		color: var(--text);
		font-size: 13px;
	}
	.lead :global(.inl) {
		vertical-align: -2px;
	}
	.rules li {
		display: list-item;
		margin-left: 18px;
		padding: 4px 0;
		border: none;
		font-size: 13px;
		list-style: disc;
	}
	.clear {
		min-height: 40px;
		border: none;
		background: none;
		color: var(--link);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
	}
</style>
