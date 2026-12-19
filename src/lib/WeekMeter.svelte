<script lang="ts">
	import { colorOf } from './palette.js';
	import type { WeekProgress } from './today.js';

	/**
	 * 19.12.2026 — the week's target of a skill (150 мин аэробики) as a bullet graph: a straight bar cut into the
	 * week's seven days, filled with the week's sum; a dark mark — where the week should be by the end of today if
	 * spread evenly; the exact numbers beside it. Deliberately unlike the day's rounded «cup»: square ends, scale,
	 * numbers. One widget for every view of «Навыки».
	 */
	interface Props {
		w: WeekProgress;
		unit: string;
		color: string;
		/** a narrow cell (rings, garden): the numbers and the bar only */
		compact?: boolean;
	}
	let { w, unit, color, compact = false }: Props = $props();

	const c = $derived(colorOf(color));
	const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
	const share = $derived(Math.min(1, w.done / w.target));
	const left = $derived(Math.max(0, w.target - w.done));
	const over = $derived(Math.max(0, w.done - w.target));
	const behind = $derived(w.current && w.done + 1e-9 < w.pace);
	const label = $derived(
		`За неделю ${fmt(w.done)} из ${fmt(w.target)} ${unit}` +
			(over ? `, сверх цели ${fmt(over)}` : left ? `, осталось ${fmt(left)}` : ', цель достигнута') +
			(w.current && w.done < w.target ? `; по графику к концу сегодня — ${fmt(w.pace)}` : '')
	);
</script>

<div class="wm" class:compact style="--c-light:{c.light};--c-dark:{c.dark}" role="img" aria-label={label} title={label}>
	<div class="nums">
		<span class="v"><b>{fmt(w.done)}</b><span class="of">/{fmt(w.target)}{compact ? '' : ` ${unit}`}</span></span>
		{#if !compact}
			<span class="state" class:ok={!left} class:behind>
				{#if over}+{fmt(over)} сверх{:else if !left}✓ цель недели{:else}осталось {fmt(left)}{/if}
			</span>
		{/if}
	</div>
	<div class="bar">
		<div class="fill" class:full={!left} style:width="{share * 100}%"></div>
		{#each [1, 2, 3, 4, 5, 6] as i (i)}<span class="tick" style:left="{(i / 7) * 100}%"></span>{/each}
		{#if w.current}<span class="pace" style:left="{(w.pace / w.target) * 100}%"></span>{/if}
	</div>
</div>

<style>
	.wm {
		--c: var(--c-light);
		display: grid;
		gap: 4px;
		width: 100%;
		min-width: 0;
		text-align: left;
	}
	@media (prefers-color-scheme: dark) {
		.wm {
			--c: var(--c-dark);
		}
	}
	.nums {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}
	/* the colours can be set from outside: on a filled card everything turns white (--wm-*) */
	.v b {
		font-size: 15px;
		font-weight: 700;
		color: var(--wm-text, var(--text));
	}
	.of {
		font-size: 13px;
		color: var(--wm-muted, var(--muted));
	}
	.state {
		font-size: 12px;
		color: var(--wm-muted, var(--muted));
		white-space: nowrap;
	}
	.state.ok,
	.state.behind {
		color: var(--wm-text, var(--text));
	}
	.state.ok {
		font-weight: 600;
	}
	.bar {
		position: relative;
		height: 10px;
		margin: 3px 0;
		border-radius: 2px;
		background: var(--wm-track, color-mix(in srgb, var(--text) 10%, transparent));
	}
	.fill {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 2px;
		background: var(--wm-fill, var(--c));
		transition: width 0.3s ease;
	}
	/* the seven days of the week: thin cuts in the bar — a scale, not a cup */
	.tick {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 1px;
		margin-left: -0.5px;
		background: var(--wm-tick, var(--surface));
		opacity: 0.9;
	}
	/* the pace: a dark line across the bar, a little taller than it */
	.pace {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		border-radius: 1px;
		background: var(--wm-pace, var(--text));
		/* a light rim: the mark reads over the fill and over the track alike */
		box-shadow: 0 0 0 1.5px var(--wm-rim, var(--surface));
	}
	.compact .v b {
		font-size: 12px;
	}
	.compact .of {
		font-size: 11px;
	}
	.compact .nums {
		justify-content: center;
	}
	.compact .bar {
		height: 7px;
		margin: 2px 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
</style>
