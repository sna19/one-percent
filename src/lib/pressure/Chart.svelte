<script lang="ts">
	import Coffee from '@lucide/svelte/icons/coffee';
	import Zap from '@lucide/svelte/icons/zap';
	import Moon from '@lucide/svelte/icons/moon';
	import { addDays, diffDays, type DateStr } from '../dates.js';
	import { bp, SLOT_LABEL, STRESS_LABEL, TARGET, type BpDay, type Sitting } from '../pressure.js';

	/**
	 * The trend: the upper and the lower number as two lines on one scale (mmHg), the aim 120/80 as dashed lines,
	 * a morning as a filled point and an evening as a ring. Under it, on the same days, what the day was like:
	 * coffee, stress, sleep — darker is more coffee, more stress, less sleep. A finger or the mouse on the chart
	 * shows the nearest sitting with its day; a tap on a day's cells opens that day.
	 */
	interface Props {
		list: Sitting[];
		days: Map<DateStr, BpDay>;
		from: DateStr;
		to: DateStr;
		onday: (date: DateStr) => void;
	}
	let { list, days, from, to, onday }: Props = $props();

	let width = $state(0);
	const L = 34;
	const R = 10;
	const T = 10;
	const PH = 190;
	const XL = 20;
	const LANE = 20;
	const lanesTop = T + PH + XL;
	const H = lanesTop + LANE * 3 + 2;
	const pw = $derived(Math.max(width - L - R, 10));
	const n = $derived(Math.max(diffDays(from, to) + 1, 1));
	const dayW = $derived(pw / n);

	const lo = $derived(Math.floor((Math.min(TARGET.dia, ...list.map((s) => s.dia)) - 6) / 10) * 10);
	const hi = $derived(Math.ceil((Math.max(TARGET.sys + 10, ...list.map((s) => s.sys)) + 6) / 10) * 10);
	const y = (v: number) => T + PH - ((v - lo) / (hi - lo)) * PH;
	const x = (date: DateStr, slot: Sitting['slot']) => L + (diffDays(from, date) + (slot === 'morning' ? 0.3 : 0.72)) * dayW;
	const ticks = $derived.by(() => {
		const out: number[] = [];
		const step = hi - lo > 80 ? 20 : 10;
		for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
		return out;
	});
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const dayLabel = (d: DateStr) => fmtDay.format(new Date(`${d}T00:00:00Z`)).replace('.', '');
	const xTicks = $derived.by(() => {
		const count = Math.max(1, Math.min(n, Math.floor(pw / 58)));
		const step = Math.ceil(n / count);
		const out: DateStr[] = [];
		for (let i = 0; i < n; i += step) out.push(addDays(from, i));
		return out;
	});
	const line = (key: 'sys' | 'dia') => list.map((s, i) => `${i ? 'L' : 'M'}${x(s.date, s.slot).toFixed(1)},${y(s[key]).toFixed(1)}`).join('');
	const dense = $derived(list.length > 60 || dayW < 9);

	// the day cells: darker is more coffee, more stress, less sleep
	const allDays = $derived(Array.from({ length: n }, (_, i) => addDays(from, i)));
	const coffeeA = (c: number | null) => (c === null ? 0 : c === 0 ? 0.06 : Math.min(0.15 + c * 0.17, 0.75));
	const stressA = (s: number | null) => (s === null ? 0 : [0.06, 0.38, 0.75][s]);
	const sleepA = (h: number | null) => (h === null ? 0 : h < 5 ? 0.75 : h < 6 ? 0.5 : h < 7 ? 0.28 : 0.06);
	const lanes = [
		{ key: 'coffee', icon: Coffee, label: 'Кофе', a: (d?: BpDay) => coffeeA(d?.coffee ?? null), text: (d?: BpDay) => (d?.coffee != null ? String(d.coffee) : '') },
		{ key: 'stress', icon: Zap, label: 'Волнение', a: (d?: BpDay) => stressA(d?.stress ?? null), text: (d?: BpDay) => (d?.stress ? '!'.repeat(d.stress) : '') },
		{ key: 'sleep', icon: Moon, label: 'Сон', a: (d?: BpDay) => sleepA(d?.sleep ?? null), text: (d?: BpDay) => (d?.sleep != null ? String(d.sleep).replace('.', ',') : '') }
	] as const;

	// the crosshair: the nearest sitting to the finger
	let hover = $state<Sitting | null>(null);
	function pick(e: PointerEvent) {
		const svg = e.currentTarget as SVGElement;
		const px = e.clientX - svg.getBoundingClientRect().left;
		let best: Sitting | null = null;
		let bd = Infinity;
		for (const s of list) {
			const d = Math.abs(x(s.date, s.slot) - px);
			if (d < bd) ((bd = d), (best = s));
		}
		hover = bd < Math.max(dayW, 24) ? best : null;
	}
	const hd = $derived(hover ? days.get(hover.date) : undefined);
	const fmtLong = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
	const tipLeft = $derived(hover ? Math.min(Math.max(x(hover.date, hover.slot) - 90, 0), Math.max(width - 180, 0)) : 0);
</script>

<div class="chart" bind:clientWidth={width}>
	<ul class="legend" aria-hidden="true">
		<li><i class="ln sys"></i>Верхнее</li>
		<li><i class="ln dia"></i>Нижнее</li>
		<li><i class="pt"></i>утро</li>
		<li><i class="pt ring"></i>вечер</li>
		<li><i class="ln aim"></i>цель {TARGET.sys}/{TARGET.dia}</li>
	</ul>
	{#if width}
		<svg {width} height={H} role="img" aria-label="Давление по дням: {list.length} замеров, цель {TARGET.sys}/{TARGET.dia}. Таблица — «Для врача» в меню.">
			{#each ticks as t (t)}
				<line class="grid" x1={L} x2={L + pw} y1={y(t)} y2={y(t)} />
				<text class="ax" x={L - 6} y={y(t) + 4} text-anchor="end">{t}</text>
			{/each}
			<line class="aim" x1={L} x2={L + pw} y1={y(TARGET.sys)} y2={y(TARGET.sys)} />
			<line class="aim" x1={L} x2={L + pw} y1={y(TARGET.dia)} y2={y(TARGET.dia)} />
			{#each xTicks as d (d)}
				<text class="ax" x={L + (diffDays(from, d) + 0.5) * dayW} y={T + PH + 15} text-anchor="middle">{dayLabel(d)}</text>
			{/each}
			{#if hover}<line class="cross" x1={x(hover.date, hover.slot)} x2={x(hover.date, hover.slot)} y1={T} y2={T + PH} />{/if}
			<path class="line sys" d={line('sys')} />
			<path class="line dia" d={line('dia')} />
			{#each list as s (s.date + s.slot)}
				{#if !dense || hover === s}
					{#each ['sys', 'dia'] as const as k (k)}
						<circle class="pt {k}" class:ring={s.slot === 'evening'} class:on={hover === s} cx={x(s.date, s.slot)} cy={y(s[k])} r={hover === s ? 5.5 : 4} />
					{/each}
				{/if}
			{/each}
			<rect class="hit" x={L} y={T} width={pw} height={PH} role="presentation" onpointermove={pick} onpointerdown={pick} onpointerleave={() => (hover = null)} />
			{#each lanes as ln, li (ln.key)}
				<g class="lane">
					<foreignObject x={8} y={lanesTop + li * LANE + 2} width={18} height={16}><span class="licon" title={ln.label}><ln.icon size={14} /></span></foreignObject>
					{#each allDays as d, i (d)}
						{@const dd = days.get(d)}
						{@const a = ln.a(dd)}
						<rect class="cell" class:empty={!a} x={L + i * dayW + (dayW > 6 ? 1 : 0)} y={lanesTop + li * LANE + 2} width={Math.max(dayW - (dayW > 6 ? 2 : 0), 1)} height={LANE - 4} rx={dayW > 6 ? 3 : 0} style:--a={a} role="button" tabindex="-1" aria-label="{dayLabel(d)}: {ln.label}" onclick={() => onday(d)} onkeydown={() => {}} />
						{#if dayW >= (ln.key === 'sleep' ? 24 : 15) && ln.text(dd)}
							<text class="ctext" class:inv={a > 0.4} x={L + (i + 0.5) * dayW} y={lanesTop + li * LANE + 14} text-anchor="middle">{ln.text(dd)}</text>
						{/if}
					{/each}
				</g>
			{/each}
		</svg>
		{#if hover}
			<div class="tip" style:left="{tipLeft}px" role="status">
				<b>{fmtLong.format(new Date(`${hover.date}T00:00:00Z`))} · {SLOT_LABEL[hover.slot]} {hover.time}</b>
				<span class="val">{bp(hover)}{#if hover.pulse}<small> · пульс {hover.pulse}</small>{/if}{#if hover.n > 1}<small> · ср. из {hover.n}</small>{/if}</span>
				{#if hd}
					<span class="f">
						{[hd.coffee != null ? `кофе ${hd.coffee}` : '', hd.stress != null ? STRESS_LABEL[hd.stress] : '', hd.sleep != null ? `сон ${String(hd.sleep).replace('.', ',')} ч` : ''].filter(Boolean).join(' · ')}
					</span>
					{#if hd.note}<span class="f">{hd.note}</span>{/if}
				{/if}
			</div>
		{/if}
	{/if}
</div>

<style>
	.chart {
		position: relative;
		--sys: #2a78d6;
		--dia: #eb6834;
		--f: #1d1d1f;
	}
	@media (prefers-color-scheme: dark) {
		.chart {
			--sys: #3987e5;
			--dia: #d95926;
			--f: #f2f2f4;
		}
	}
	svg {
		display: block;
		overflow: visible;
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin: 0 0 6px;
		padding: 0;
		list-style: none;
		font-size: 12px;
		color: var(--muted);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.legend .ln {
		width: 16px;
		height: 2px;
		border-radius: 1px;
	}
	.legend .ln.sys {
		background: var(--sys);
	}
	.legend .ln.dia {
		background: var(--dia);
	}
	.legend .ln.aim {
		height: 0;
		border-top: 2px dashed var(--muted);
	}
	.legend .pt {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--muted);
	}
	.legend .pt.ring {
		box-sizing: border-box;
		background: none;
		border: 2px solid var(--muted);
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
		opacity: 0.6;
	}
	.ax {
		fill: var(--muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.aim {
		stroke: var(--muted);
		stroke-width: 1.5;
		stroke-dasharray: 5 4;
	}
	.cross {
		stroke: var(--muted);
		stroke-width: 1;
	}
	.line {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.line.sys {
		stroke: var(--sys);
	}
	.line.dia {
		stroke: var(--dia);
	}
	.pt {
		stroke: var(--surface);
		stroke-width: 2;
	}
	.pt.sys {
		fill: var(--sys);
	}
	.pt.dia {
		fill: var(--dia);
	}
	.pt.ring {
		fill: var(--surface);
		stroke-width: 2;
	}
	.pt.ring.sys {
		stroke: var(--sys);
	}
	.pt.ring.dia {
		stroke: var(--dia);
	}
	.hit {
		fill: transparent;
		cursor: crosshair;
	}
	.cell {
		fill: var(--f);
		fill-opacity: var(--a);
		cursor: pointer;
	}
	.cell.empty {
		fill: none;
		stroke: var(--line);
		stroke-width: 1;
		stroke-dasharray: 2 2;
	}
	.ctext {
		fill: var(--text);
		font-size: 10.5px;
		font-weight: 600;
		pointer-events: none;
	}
	.ctext.inv {
		fill: var(--bg);
	}
	.licon {
		display: inline-flex;
		color: var(--muted);
	}
	.tip {
		position: absolute;
		top: 34px;
		z-index: 2;
		display: grid;
		gap: 2px;
		width: 180px;
		box-sizing: border-box;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--surface);
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.14);
		font-size: 12px;
		pointer-events: none;
	}
	.tip .val {
		font-size: 17px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.tip small {
		font-size: 12px;
		font-weight: 400;
		color: var(--muted);
	}
	.tip .f {
		color: var(--muted);
	}
</style>
