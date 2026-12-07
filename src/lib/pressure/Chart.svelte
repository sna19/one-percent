<script lang="ts">
	import { addDays, diffDays, type DateStr } from '../dates.js';
	import { bp, factorDays, hits, SLOT_LABEL, TARGET, valueLabel, type Factor, type FactorValue, type Sitting } from '../pressure.js';

	/**
	 * The trend: the upper and the lower number as two lines on one scale (mmHg), the aim 120/80 as dashed lines,
	 * a morning as a filled point and an evening as a ring. Under it, on the same days, a lane per factor shown:
	 * darker is further past its border (more coffee, less sleep); a dashed cell is an after-day of a factor that hit
	 * earlier. A factor in focus paints its days behind the lines — do the numbers rise on them? A finger on the chart
	 * shows the nearest sitting with its day; a tap on a day's cell opens that day, on a lane's name — focuses it.
	 */
	interface Props {
		list: Sitting[];
		/** the lanes: the factors chosen for the chart */
		factors: Factor[];
		/** every factor in use: the tooltip tells them all */
		allFactors: Factor[];
		values: FactorValue[];
		notes: Map<DateStr, string>;
		from: DateStr;
		to: DateStr;
		focus: Factor | null;
		onfocus: (f: Factor) => void;
		onday: (date: DateStr) => void;
	}
	let { list, factors, allFactors, values, notes, from, to, focus, onfocus, onday }: Props = $props();

	let width = $state(0);
	const L = 34;
	const R = 10;
	const T = 10;
	const PH = 190;
	const XL = 20;
	const LANE = 30;
	const CELL = 14;
	const lanesTop = T + PH + XL;
	const H = $derived(lanesTop + LANE * factors.length + (factors.length ? 2 : 0));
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
	const allDays = $derived(Array.from({ length: n }, (_, i) => addDays(from, i)));

	/** how dark a day's cell is: past the border 0.5–0.8, short of it 0.1–0.35, the closer the darker */
	function shade(f: Factor, v: number): number {
		if (f.kind === 'yesno') return v ? 0.75 : 0;
		const span = (a: number, b: number) => Math.min(Math.max(a / (b || 1), 0), 1);
		if (f.direction === 'above')
			return hits(f, v) ? 0.5 + 0.3 * span(v - f.threshold, f.max - f.threshold) : 0.1 + 0.25 * span(v - f.min, f.threshold - f.min);
		return hits(f, v) ? 0.5 + 0.3 * span(f.threshold - v, f.threshold - f.min) : 0.35 - 0.25 * span(v - f.threshold, f.max - f.threshold);
	}
	const short = (f: Factor, v: number) => (f.kind === 'yesno' ? (v ? '✓' : '') : f.kind === 'scale' ? '•'.repeat(v) : String(v).replace('.', ','));

	const lanes = $derived(
		factors.map((f) => {
			const own = new Map(values.filter((v) => v.factorId === f.id).map((v) => [v.date, v.value]));
			return { f, own, state: factorDays(f, values, allDays) };
		})
	);
	/** the focused factor's days, behind the lines */
	const bands = $derived.by(() => {
		if (!focus) return [];
		const st = factorDays(focus, values, allDays);
		return allDays.map((d, i) => [d, i] as const).filter(([d]) => st.get(d) === 'with');
	});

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
	/** what the hovered day was like: every factor noted, and those still acting from an earlier day */
	const hoverFactors = $derived.by(() => {
		if (!hover) return [];
		const d = hover.date;
		const out: string[] = [];
		for (const f of allFactors) {
			const own = values.find((v) => v.factorId === f.id && v.date === d);
			if (own && (f.kind !== 'yesno' || own.value)) out.push(f.kind === 'yesno' ? f.name : `${f.name}: ${valueLabel(f, own.value)}`);
			else if (f.lagDays) {
				const back = values
					.filter((v) => v.factorId === f.id && v.date < d && hits(f, v.value) && diffDays(v.date, d) <= f.lagDays)
					.map((v) => diffDays(v.date, d));
				if (back.length) out.push(`${f.name}: ${Math.min(...back)} дн. назад`);
			}
		}
		return out;
	});
	const fmtLong = new Intl.DateTimeFormat('ru', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
	const tipLeft = $derived(hover ? Math.min(Math.max(x(hover.date, hover.slot) - 95, 0), Math.max(width - 190, 0)) : 0);
</script>

<div class="chart" bind:clientWidth={width}>
	<ul class="legend" aria-hidden="true">
		<li><i class="ln sys"></i>Верхнее</li>
		<li><i class="ln dia"></i>Нижнее</li>
		<li><i class="pt"></i>утро</li>
		<li><i class="pt ring"></i>вечер</li>
		<li><i class="ln aim"></i>цель {TARGET.sys}/{TARGET.dia}</li>
		{#if focus}<li><i class="band"></i>дни «{focus.name}»</li>{/if}
	</ul>
	{#if width}
		<svg {width} height={H} role="img" aria-label="Давление по дням: {list.length} замеров, цель {TARGET.sys}/{TARGET.dia}. Таблица — «Для врача» в меню.">
			{#each bands as [d, i] (d)}
				<rect class="band" x={L + i * dayW} y={T} width={dayW} height={PH} />
			{/each}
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
			{#each lanes as ln, li (ln.f.id)}
				{@const top = lanesTop + li * LANE}
				{@const focused = focus?.id === ln.f.id}
				<g class="lane" class:focused>
					<text
						class="lname"
						x={L}
						y={top + 10}
						role="button"
						tabindex="0"
						aria-pressed={focused}
						aria-label="{ln.f.name}: {focused ? 'снять выделение' : 'выделить дни на графике'}"
						onclick={() => onfocus(ln.f)}
						onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && onfocus(ln.f)}>{ln.f.name}{ln.f.lagDays ? ` · и ${ln.f.lagDays} дн. после` : ''}</text
					>
					{#each allDays as d, i (d)}
						{@const v = ln.own.get(d)}
						{@const a = v === undefined ? 0 : shade(ln.f, v)}
						{@const lag = !a && ln.state.get(d) === 'with'}
						{@const cx = L + i * dayW + (dayW > 6 ? 1 : 0)}
						{@const cw = Math.max(dayW - (dayW > 6 ? 2 : 0), 1)}
						<rect class="cell" class:empty={!a && !lag} class:lag x={cx} y={top + 13} width={cw} height={CELL} rx={dayW > 6 ? 3 : 0} style:--a={a} role="button" tabindex="-1" aria-label="{dayLabel(d)}: {ln.f.name}" onclick={() => onday(d)} onkeydown={() => {}} />
						{#if v !== undefined && a}
							{@const t = short(ln.f, v)}
							{#if t && dayW >= t.length * 6.5 + 6}
								<text class="ctext" class:inv={a > 0.4} x={L + (i + 0.5) * dayW} y={top + 24} text-anchor="middle">{t}</text>
							{/if}
						{/if}
					{/each}
				</g>
			{/each}
		</svg>
		{#if hover}
			<div class="tip" style:left="{tipLeft}px" role="status">
				<b>{fmtLong.format(new Date(`${hover.date}T00:00:00Z`))} · {SLOT_LABEL[hover.slot]} {hover.time}</b>
				<span class="val">{bp(hover)}{#if hover.pulse}<small> · пульс {hover.pulse}</small>{/if}{#if hover.n > 1}<small> · ср. из {hover.n}</small>{/if}</span>
				{#if hoverFactors.length}<span class="f">{hoverFactors.join(' · ')}</span>{/if}
				{#if notes.get(hover.date)}<span class="f">{notes.get(hover.date)}</span>{/if}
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
		--band: #eda100;
	}
	@media (prefers-color-scheme: dark) {
		.chart {
			--sys: #3987e5;
			--dia: #d95926;
			--f: #f2f2f4;
			--band: #f2b630;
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
	.legend .band {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--band) 30%, transparent);
	}
	rect.band {
		fill: var(--band);
		fill-opacity: 0.16;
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
	.lname {
		fill: var(--muted);
		font-size: 11px;
		cursor: pointer;
	}
	.lname:focus-visible {
		outline: none;
		text-decoration: underline;
	}
	.focused .lname {
		fill: var(--text);
		font-weight: 700;
	}
	.cell {
		fill: var(--f);
		fill-opacity: var(--a);
		cursor: pointer;
	}
	.focused .cell {
		fill: var(--band);
	}
	.cell.empty {
		fill: none;
		stroke: var(--line);
		stroke-width: 1;
		stroke-dasharray: 2 2;
	}
	.cell.lag {
		fill: var(--f);
		fill-opacity: 0.08;
		stroke: var(--muted);
		stroke-width: 1;
		stroke-dasharray: 3 2;
	}
	.focused .cell.lag {
		fill: var(--band);
		fill-opacity: 0.25;
		stroke: var(--band);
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
	.focused .ctext.inv {
		fill: #1d1d1f;
	}
	.tip {
		position: absolute;
		top: 34px;
		z-index: 2;
		display: grid;
		gap: 2px;
		width: 190px;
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
