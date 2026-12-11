<script lang="ts">
	import { addDays, diffDays, type DateStr } from '../dates.js';
	import { bp, factorDays, hits, NORM, rolling7, SLOT_LABEL, TARGET, valueLabel, type BpEvent, type Factor, type FactorValue, type Sitting } from '../pressure.js';

	/**
	 * The trend (owner 11.12.2026, six points from a review of the chart): the 7 days' mean of the upper and the lower
	 * number is the main line — doctors judge home readings by it; the mornings and the evenings each a thin line of
	 * their own (filled points and rings), not one saw; a sitting of several readings — its mean with whiskers to the
	 * lowest and the highest; an invalid reading grey and out of the means; the aim of the treatment as a band below
	 * 130/80, the norm's border 120 a thin line; the events as vertical lines. Under it, on the same days, a lane per factor shown:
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
		events?: BpEvent[];
		/** the plot's height: taller on the full screen */
		ph?: number;
	}
	let { list, factors, allFactors, values, notes, from, to, focus, onfocus, onday, events = [], ph = 190 }: Props = $props();

	let width = $state(0);
	const L = 34;
	const R = 10;
	const T = 10;
	const XL = 20;
	const LANE = 30;
	const CELL = 14;
	const PH = $derived(ph);
	const lanesTop = $derived(T + PH + XL);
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
	/** a thin line of one time of day: the valid sittings only, the invalid ones are not joined */
	const line = (key: 'sys' | 'dia', slot: Sitting['slot']) =>
		list
			.filter((s) => s.slot === slot && !s.invalid)
			.map((s, i) => `${i ? 'L' : 'M'}${x(s.date, s.slot).toFixed(1)},${y(s[key]).toFixed(1)}`)
			.join('');
	const dense = $derived(list.length > 60 || dayW < 9);
	const allDays = $derived(Array.from({ length: n }, (_, i) => addDays(from, i)));
	/** the main line: the 7 days' mean at each day's middle */
	const roll = $derived(rolling7(list, allDays));
	const rollOf = (d: DateStr) => roll.find((r) => r.date === d);
	const xDay = (d: DateStr) => L + (diffDays(from, d) + 0.5) * dayW;
	const mean = (key: 'sys' | 'dia') => roll.map((r, i) => `${i ? 'L' : 'M'}${xDay(r.date).toFixed(1)},${y(r[key]).toFixed(1)}`).join('');
	const shownEvents = $derived(events.filter((e) => e.date >= from && e.date <= to));
	const evShort = (s: string) => (s.length > 22 ? `${s.slice(0, 21)}…` : s);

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
	const hoverEvents = $derived(hover ? events.filter((e) => e.date === hover!.date).map((e) => e.label) : []);
	const hoverRoll = $derived(hover ? rollOf(hover.date) : undefined);
	const spread = (s: Sitting) => `${s.min.sys === s.max.sys ? s.min.sys : `${s.min.sys}–${s.max.sys}`}/${s.min.dia === s.max.dia ? s.min.dia : `${s.min.dia}–${s.max.dia}`}`;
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
		<li><i class="ln main sys"></i><i class="ln main dia"></i>среднее за 7 дней</li>
		<li><i class="pt"></i>утро</li>
		<li><i class="pt ring"></i>вечер</li>
		<li><i class="zone"></i>цель ниже {TARGET.sys}/{TARGET.dia}</li>
		<li><i class="ln norm"></i>норма {NORM.sys}</li>
		{#if shownEvents.length}<li><i class="vl"></i>событие</li>{/if}
		{#if list.some((s) => s.invalid)}<li><i class="pt grey"></i>не в покое</li>{/if}
		{#if focus}<li><i class="band"></i>дни «{focus.name}»</li>{/if}
	</ul>
	{#if width}
		<svg {width} height={H} role="img" aria-label="Давление по дням: {list.length} замеров, среднее за 7 дней, цель ниже {TARGET.sys}/{TARGET.dia}. Таблица — «Для врача» в меню.">
			{#each bands as [d, i] (d)}
				<rect class="band" x={L + i * dayW} y={T} width={dayW} height={PH} />
			{/each}
			<!-- the aim of the treatment: below 130 for the upper, below 80 for the lower -->
			<rect class="zone" x={L} y={y(TARGET.sys)} width={pw} height={T + PH - y(TARGET.sys)} />
			<rect class="zone" x={L} y={y(TARGET.dia)} width={pw} height={T + PH - y(TARGET.dia)} />
			{#each ticks as t (t)}
				<line class="grid" x1={L} x2={L + pw} y1={y(t)} y2={y(t)} />
				<text class="ax" x={L - 6} y={y(t) + 4} text-anchor="end">{t}</text>
			{/each}
			<line class="norm" x1={L} x2={L + pw} y1={y(NORM.sys)} y2={y(NORM.sys)} />
			<text class="zl" x={L + pw - 4} y={y(TARGET.sys) + 12} text-anchor="end">цель &lt; {TARGET.sys}</text>
			<text class="zl" x={L + pw - 4} y={y(TARGET.dia) + 12} text-anchor="end">&lt; {TARGET.dia}</text>
			{#each shownEvents as e (e.id)}
				{@const ex = xDay(e.date)}
				<line class="ev" x1={ex} x2={ex} y1={T} y2={T + PH} />
				<text class="evt" x={ex + 3} y={T + 4} transform="rotate(90 {ex + 3} {T + 4})">{evShort(e.label)}</text>
			{/each}
			{#each xTicks as d (d)}
				<text class="ax" x={L + (diffDays(from, d) + 0.5) * dayW} y={T + PH + 15} text-anchor="middle">{dayLabel(d)}</text>
			{/each}
			{#if hover}<line class="cross" x1={x(hover.date, hover.slot)} x2={x(hover.date, hover.slot)} y1={T} y2={T + PH} />{/if}
			{#each ['sys', 'dia'] as const as k (k)}
				<path class="line thin {k}" d={line(k, 'morning')} />
				<path class="line thin eve {k}" d={line(k, 'evening')} />
			{/each}
			{#each list as s (s.date + s.slot)}
				{#if !s.invalid && s.n > 1}
					{#each ['sys', 'dia'] as const as k (k)}
						{#if s.max[k] > s.min[k]}<line class="wh {k}" x1={x(s.date, s.slot)} x2={x(s.date, s.slot)} y1={y(s.min[k])} y2={y(s.max[k])} />{/if}
					{/each}
				{/if}
				{#if !dense || hover === s || s.invalid}
					{#each ['sys', 'dia'] as const as k (k)}
						<circle class="pt {k}" class:ring={s.slot === 'evening'} class:grey={s.invalid} class:on={hover === s} cx={x(s.date, s.slot)} cy={y(s[k])} r={hover === s ? 5.5 : 3.5} />
					{/each}
				{/if}
			{/each}
			<path class="line main sys" d={mean('sys')} />
			<path class="line main dia" d={mean('dia')} />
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
				<span class="val" class:greyv={hover.invalid}>{bp(hover)}{#if hover.pulse}<small> · пульс {hover.pulse}</small>{/if}{#if hover.n > 1}<small> · ср. из {hover.n}</small>{/if}</span>
				{#if hover.n > 1}<span class="f">разброс {spread(hover)}</span>{/if}
				{#if hover.invalid}<span class="f">не в покое — не в средних</span>{:else if hover.readings.some((r) => r.invalid)}<span class="f">замер не в покое — не в среднем</span>{/if}
				{#if hoverRoll}<span class="f">среднее за 7 дней: <b>{bp(hoverRoll)}</b></span>{/if}
				{#if hoverEvents.length}<span class="f ev">{hoverEvents.join(' · ')}</span>{/if}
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
		--zone: #1baf7a;
		--grey: #a1a1a6;
	}
	@media (prefers-color-scheme: dark) {
		.chart {
			--sys: #3987e5;
			--dia: #d95926;
			--f: #f2f2f4;
			--band: #f2b630;
			--zone: #199e70;
			--grey: #6e6e73;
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
	.legend .ln.main {
		width: 12px;
		height: 3px;
		border-radius: 2px;
	}
	.legend .ln.main.sys {
		margin-inline-end: -3px;
	}
	.legend .ln.norm {
		height: 0;
		border-top: 1.5px dotted var(--muted);
	}
	.legend .zone {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--zone) 22%, transparent);
	}
	.legend .vl {
		width: 0;
		height: 12px;
		border-inline-start: 1.5px dashed var(--muted);
	}
	.legend .pt.grey {
		background: var(--grey);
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
	rect.zone {
		fill: var(--zone);
		fill-opacity: 0.07;
	}
	.norm {
		stroke: var(--muted);
		stroke-width: 1;
		stroke-dasharray: 1.5 3;
	}
	/* the labels over the lines keep a ring of the card's colour, so they read on top of the data */
	.zl,
	.evt {
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 3px;
		stroke-linejoin: round;
	}
	.zl {
		fill: var(--zone);
		font-size: 10.5px;
		font-weight: 600;
	}
	.ev {
		stroke: var(--muted);
		stroke-width: 1.2;
		stroke-dasharray: 4 3;
	}
	.evt {
		fill: var(--muted);
		font-size: 10px;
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
	.line.thin {
		stroke-width: 1.25;
		stroke-opacity: 0.45;
	}
	.line.thin.eve {
		stroke-dasharray: 4 3;
	}
	.line.main {
		stroke-width: 3;
	}
	.wh {
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-opacity: 0.6;
	}
	.wh.sys {
		stroke: var(--sys);
	}
	.wh.dia {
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
	.pt {
		fill-opacity: 0.85;
	}
	.pt.grey {
		fill: var(--grey);
		stroke: var(--surface);
	}
	.pt.ring.grey {
		fill: var(--surface);
		stroke: var(--grey);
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
	.tip .greyv {
		color: var(--grey);
	}
	.tip .f.ev {
		color: var(--text);
	}
</style>
