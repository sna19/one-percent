<script lang="ts">
	import { addDays, diffDays, type DateStr } from '../dates.js';
	import { fmt, type TrendPoint } from '../food.js';

	/**
	 * The weight: each weighing a small point, the trend (a smoothed average) a line through them — the trend is what
	 * to read, the points only show the day's water and salt. A finger on the chart shows the nearest day.
	 */
	interface Props {
		points: TrendPoint[];
		from: DateStr;
		to: DateStr;
	}
	let { points, from, to }: Props = $props();

	let width = $state(0);
	const L = 36;
	const R = 10;
	const T = 10;
	const PH = 170;
	const XL = 20;
	const H = T + PH + XL;
	const pw = $derived(Math.max(width - L - R, 10));
	const n = $derived(Math.max(diffDays(from, to), 1));
	const shown = $derived(points.filter((p) => p.date >= from && p.date <= to));
	const vals = $derived(shown.flatMap((p) => [p.kg, p.trend]));
	const lo = $derived(vals.length ? Math.floor(Math.min(...vals) - 0.5) : 60);
	const hi = $derived(vals.length ? Math.ceil(Math.max(...vals) + 0.5) : 90);
	const x = (d: DateStr) => L + (diffDays(from, d) / n) * pw;
	const y = (v: number) => T + PH - ((v - lo) / Math.max(hi - lo, 1)) * PH;
	const ticks = $derived.by(() => {
		const span = hi - lo;
		const step = span > 30 ? 10 : span > 12 ? 5 : span > 5 ? 2 : 1;
		const out: number[] = [];
		for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
		return out;
	});
	const fmtDay = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const dayLabel = (d: DateStr) => fmtDay.format(new Date(`${d}T00:00:00Z`)).replace('.', '');
	const xTicks = $derived.by(() => {
		const count = Math.max(1, Math.floor(pw / 64));
		const step = Math.max(1, Math.ceil(n / count));
		const out: DateStr[] = [];
		for (let i = 0; i <= n; i += step) out.push(addDays(from, i));
		return out;
	});
	const line = $derived(shown.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.trend).toFixed(1)}`).join(''));

	let hover = $state<TrendPoint | null>(null);
	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const px = e.clientX - r.left;
		let best: TrendPoint | null = null;
		for (const p of shown) if (!best || Math.abs(x(p.date) - px) < Math.abs(x(best.date) - px)) best = p;
		hover = best;
	}
</script>

<div class="wc" bind:clientWidth={width}>
	<div class="legend" aria-hidden="true">
		<span><i class="dot"></i>взвешивания</span>
		<span><i class="ln"></i>тренд</span>
	</div>
	{#if width}
		<svg {width} height={H} role="img" aria-label="Вес и тренд с {dayLabel(from)} по {dayLabel(to)}" onpointermove={move} onpointerdown={move} onpointerleave={() => (hover = null)}>
			{#each ticks as v (v)}
				<line class="grid" x1={L} x2={L + pw} y1={y(v)} y2={y(v)} />
				<text class="ax" x={L - 6} y={y(v) + 4} text-anchor="end">{v}</text>
			{/each}
			{#each xTicks as d (d)}
				<text class="ax" x={x(d)} y={H - 4} text-anchor="middle">{dayLabel(d)}</text>
			{/each}
			{#each shown as p (p.date)}
				<circle class="pt" cx={x(p.date)} cy={y(p.kg)} r="3" />
			{/each}
			{#if shown.length > 1}<path class="tr" d={line} />{/if}
			{#if hover}
				<line class="cross" x1={x(hover.date)} x2={x(hover.date)} y1={T} y2={T + PH} />
				<circle class="hp" cx={x(hover.date)} cy={y(hover.trend)} r="5" />
			{/if}
		</svg>
		{#if hover}
			<div class="tip" style="left: {Math.min(Math.max(x(hover.date), 70), width - 70)}px">
				<b>{dayLabel(hover.date)}</b> · {fmt(hover.kg, 1)} кг <span>· тренд {fmt(hover.trend, 1)}</span>
			</div>
		{/if}
	{/if}
</div>

<style>
	.wc {
		position: relative;
		touch-action: pan-y;
	}
	svg {
		display: block;
	}
	.legend {
		display: flex;
		gap: 14px;
		margin: 0 0 4px;
		font-size: 12px;
		color: var(--muted);
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--muted);
	}
	.ln {
		width: 16px;
		height: 2px;
		background: var(--ink-teal);
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
	}
	.ax {
		fill: var(--muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.pt {
		fill: var(--muted);
		opacity: 0.7;
	}
	.tr {
		fill: none;
		stroke: var(--ink-teal);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.cross {
		stroke: var(--muted);
		stroke-dasharray: 3 3;
	}
	.hp {
		fill: var(--ink-teal);
		stroke: var(--surface);
		stroke-width: 2;
	}
	.tip {
		position: absolute;
		top: 18px;
		transform: translateX(-50%);
		padding: 4px 8px;
		border-radius: 8px;
		background: var(--text);
		color: var(--bg);
		font-size: 12px;
		white-space: nowrap;
		pointer-events: none;
		font-variant-numeric: tabular-nums;
	}
	.tip span {
		opacity: 0.75;
	}
</style>
